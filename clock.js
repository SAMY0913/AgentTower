const lunar=new Intl.DateTimeFormat('en-u-ca-chinese',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric'})
export function shanghai(now=new Date()){
  const d=new Date(now.valueOf()+28800000)
  const minutes=d.getUTCHours()*60+d.getUTCMinutes()
  const date=100*(1+d.getUTCMonth())+d.getUTCDate()
  const parts=Object.fromEntries(lunar.formatToParts(now).map(p=>[p.type,p.value]))
  const festival=date===1231||date===101?'newyear':date>=1220&&date<=1226?'christmas':
    parts.month==='1'&&Number(parts.day)<=15?'spring':''
  return {night:minutes>=1080||minutes<360,sleep:minutes>=1425||minutes<360,festival}
}
