// Run one service at a time. Never print raw responses, request URLs or exceptions.
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { strict as assert } from 'node:assert'

const names = { kakao: 'KAKAO_REST_API_KEY', tmap: 'TMAP_APP_KEY', tago: 'TAGO_SERVICE_KEY' }
const mode = process.argv[2]
const minutes = seconds => Number.isFinite(seconds) ? Math.ceil(seconds / 60) : null
const list = item => Array.isArray(item) ? item : item ? [item] : []
const places = data => list(data.documents).slice(0, 3).map(p => ({
  장소: p.place_name, 주소: p.road_address_name || p.address_name, 경도: p.x, 위도: p.y
}))
const routes = data => list(data.metaData?.plan?.itineraries).slice(0, 3).map(r => ({
  총분: minutes(r.totalTime), 도보분: minutes(r.totalWalkTime), 환승: r.transferCount,
  요금: r.fare?.regular?.totalFare, 경로: list(r.legs).map(l => l.route || l.mode)
}))
const items = data => list(data.response?.body?.items?.item)
const buses = data => items(data).slice(0, 5).map(b => ({
  출발: b.depPlaceNm, 도착: b.arrPlaceNm, 출발시각: b.depPlandTime, 도착시각: b.arrPlandTime,
  등급: b.gradeNm, 요금: b.charge
}))
function check() {
  assert.equal(places({documents:[{place_name:'예시',x:'127',y:'37'}]})[0].경도,'127')
  assert.equal(routes({metaData:{plan:{itineraries:[{totalTime:121}]}}})[0].총분,3)
  assert.equal(buses({response:{body:{items:{item:{charge:123}}}}})[0].요금,123)
  assert.deepEqual(items({}),[])
  console.log('가상 응답 검사 통과 (외부 호출 없음)')
}
async function main() {
  if (mode === 'check') return check()
  const env = parseEnv(readFileSync(new URL('../.env.local',import.meta.url),'utf8'))
  if (mode === 'status') {
    for (const [service, name] of Object.entries(names)) console.log(service,env[name]?.trim()?'입력됨':'미입력')
    return
  }
  if (!Object.hasOwn(names,mode)) throw Error()
  let key = env[names[mode]]?.trim()
  if (!key) return console.log(mode,'미입력, 호출 생략')
  if (mode === 'tago' && key.includes('%')) key=decodeURIComponent(key)
  async function get(url,options={}) {
    const res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(12000)})
    if (!res.ok) {
      console.log(mode,'HTTP',res.status)
      if (mode==='tmap') {
        const data=await res.json().catch(()=>null)
        const err=data?.error ?? data?.result ?? data
        const code=String(err?.code ?? err?.errorCode ?? '')
        if (/^[A-Za-z]{0,4}[0-9]{1,8}$/.test(code)) console.log('오류 코드',code)
        const message=JSON.stringify(data)
        for (const [pattern,label] of [
          [/미신청|신청하지|구매하지|가입하지|not subscribed|미가입|subscription|구매한 상품/i,'상품 신청'],
          [/권한|permission|not authorized|forbidden|access denied/i,'접근 권한'],
          [/유효하지|invalid|등록되지|not found/i,'유효성 또는 등록'],
          [/app.?key|인증키/i,'앱 키'],
          [/quota|한도|초과|exceed/i,'호출 한도'],
          [/등록된 IP|허용 IP|IP address/i,'IP 제한']
        ]) if (pattern.test(message)) console.log('오류 관련 항목',label)
      }
      throw Error()
    }
    const data=await res.json()
    if (mode==='kakao' && !Array.isArray(data.documents)) throw Error()
    if (mode==='tmap' && !data.metaData?.plan?.itineraries) throw Error()
    if (mode==='tago' && !['00','0000','0'].includes(String(data.response?.header?.resultCode))) throw Error()
    return data
  }
  function show(result) {
    const s=JSON.stringify(result,null,2)
    if ([key,encodeURIComponent(key),...Object.values(names).map(n=>env[n])].some(k=>k && s.includes(k))) throw Error()
    console.log(s)
  }
  if (mode==='kakao') {
    for (const query of ['강남역 2호선','서울고속버스터미널']) {
      const url=new URL('https://dapi.kakao.com/v2/local/search/keyword.json')
      url.search=new URLSearchParams({query,size:'3'})
      show(places(await get(url,{headers:{Authorization:'KakaoAK '+key}})))
    }
  } else if (mode==='tmap') {
    // Approximate Gangnam Station to Seoul Express Bus Terminal. Optional verified coordinates.
    const args=process.argv.slice(3)
    const coords=args.length?args:['127.0276','37.4979','127.0052','37.5051']
    if (coords.length!==4 || !coords.every(c=>/^\d{2,3}\.\d+$/.test(c))) throw Error()
    const [startX,startY,endX,endY]=coords
    show(routes(await get('https://apis.openapi.sk.com/transit/routes',{
      method:'POST',headers:{appKey:key,'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({startX,startY,endX,endY,count:3,lang:0,format:'json'})
    })))
  } else {
    const request=(op,params)=>{
      const url=new URL('https://apis.data.go.kr/1613000/ExpBusInfo/'+op)
      url.search=new URLSearchParams({serviceKey:key,_type:'json',numOfRows:'100',...params})
      return get(url)
    }
    const [depTerminalId,arrTerminalId,depPlandTime]=process.argv.slice(3)
    if (!depTerminalId) {
      for (const terminalNm of ['서울','청주']) {
        const data=await request('GetExpBusTrminlList',{terminalNm})
        show(items(data).map(t=>({터미널:t.terminalNm,ID:t.terminalId})))
      }
    } else {
      if (![depTerminalId,arrTerminalId].every(s=>s && /^[A-Za-z0-9]+$/.test(s)) || !/^\d{8}$/.test(depPlandTime||'')) throw Error()
      show(buses(await request('GetStrtpntAlocFndExpbusInfo',{depTerminalId,arrTerminalId,depPlandTime})))
    }
  }
}
main().catch(()=>{console.error('조회 실패. 인증 설정, 신청 상품, 입력 항목 또는 네트워크 확인 필요.');process.exitCode=1})
