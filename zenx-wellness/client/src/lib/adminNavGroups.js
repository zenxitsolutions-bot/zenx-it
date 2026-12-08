export const ADMIN_NAV_GROUPS = [
  {id:'overview',label:'Overview',paths:['/app/overview','/app/insights']},
  {id:'clients',label:'Clients',paths:['/app/clients','/app/enquiries']},
  {id:'payments',label:'Payments',paths:['/app/payments']},
  {id:'planning',label:'Planning',paths:['/app/plans','/app/plan','/app/recipes','/app/activities','/app/calls']},
  {id:'communication',label:'Communication',paths:['/app/messages','/app/reports']},
  {id:'administration',label:'Administration',paths:['/app/users','/app/permissions','/app/organisation','/app/email-log']},
];

// Input is already permission-filtered; grouping must never add a hidden link back.
export function groupAdminNav(items) {
  const groups=ADMIN_NAV_GROUPS.map((group)=>({...group,items:group.paths.flatMap((path)=>items.filter((item)=>item.to===path))})).filter((group)=>group.items.length);
  const remaining=items.filter((item)=>!ADMIN_NAV_GROUPS.some((group)=>group.paths.includes(item.to)));
  if(remaining.length) groups.push({id:'more',label:'More',items:remaining});
  return groups;
}
export function activeAdminGroup(groups,pathname,companySlug) {
  return groups.find((group)=>group.items.some((item)=>{
    const path=`/${companySlug}${item.to}`;
    return pathname===path || pathname.startsWith(path+'/');
  }))?.id;
}
