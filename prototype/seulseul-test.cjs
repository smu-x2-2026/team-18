const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'msedge'})
try{
const p=await b.newPage({viewport:{width:1100,height:850}}),errors=[]
p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(2200)
await p.goto(require('url').pathToFileURL(require('path').resolve('seulseul.html')).href)
const click=name=>p.getByRole('button',{name,exact:true}).click(),check=async t=>assert.ok((await p.innerText('body')).includes(t),t)
const snap=async n=>{await p.mouse.move(0,0);await p.screenshot({path:'seulseul-'+n+'.png',fullPage:true});assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))}
await snap('desktop')
await p.setViewportSize({width:390,height:844})
await snap('A');await click('+10분');await snap('B');await check('카페 25분');await click('취소')
await check('5분 더 운동해도');await click('+25분');await snap('C');await check('15:25');await click('20분으로 조정안 보기');await click('카페 15분 줄이고 적용');await check('13:35 출발 예정')
await click('변경 되돌리기');await check('최대 20분')
await click('직접');await p.fill('[name=stay]','25');await click('결과 미리보기');await click('카페 5분 줄이고 적용');await check('10분 더 운동해도')
await click('처음부터');await click('5분 경과');await check('지금 출발하면');await click('5분 경과');await check('카페 25분')
for(let i=0;i<3;i++)await click('5분 경과')
await check('이후 일정 수정하기');await check('15:25')
await click('일정 편집');await p.fill('[name=meal]','30');await click('저장하고 다시 계산');await check('조정 필요')
await click('처음부터');await click('일시정지');await click('계속 진행');await click('+5분');await click('13:20 출발로 확정');await check('13:20 출발 예정')
await p.clock.install()
await p.reload()
await p.clock.fastForward(300000);await check('지금 출발하면')
await p.clock.fastForward(300000);await check('카페 25분')
await p.clock.fastForward(900000);await check('15:25');await check('이후 일정 수정하기')
assert.deepEqual(errors,[]);console.log('PASS')
}finally{await b.close()}
})()
