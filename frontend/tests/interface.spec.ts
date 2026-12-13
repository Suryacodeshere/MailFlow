import {test, expect, type Page} from '@playwright/test';

const sizes=[
  {width:1366,height:900},
  {width:820,height:1024},
  {width:390,height:844}
];

async function check(page:Page,name:string){
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth),name).toBeLessThanOrEqual(1);
  const dialog=page.locator('dialog:visible').last();
  if(await dialog.count())expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth),name).toBeLessThanOrEqual(1);
  if(process.env.UI_CAPTURES)await page.screenshot({path:'.next/captures/'+page.viewportSize()?.width+'-'+name+'.png',animations:'disabled',fullPage:true});
}

for(const viewport of sizes){
  test('Public pages '+viewport.width,async({page})=>{
    await page.setViewportSize(viewport);
    const items:object[]=[];
    await page.route('**/api/guest',route=>{
      const body=route.request().postDataJSON();
      if(body?.action==='schedule'){
        items.unshift({...body,id:'first',status:'SCHEDULED',scheduledAt:new Date(Date.now()+body.delay*1000)});
      }
      return route.fulfill({json:{limit:5,serverTime:Date.now(),expiresAt:Date.now()+1800000,items}});
    });
    await page.goto('/');
    await expect(page.getByRole('link',{name:'Try live demo'})).toBeVisible();
    await check(page,'home');
    await page.getByRole('link',{name:'Try live demo'}).click();
    await expect(page.getByText('5 of 5 tests left')).toBeVisible();
    await check(page,'demo');
    await page.getByRole('button',{name:'Send in 1 min'}).click();
    await expect(page.getByText('4 of 5 tests left')).toBeVisible();
    await check(page,'pending');
    await page.getByRole('button',{name:/Welcome to MailFlow/}).click();
    await check(page,'test-preview');
    await page.keyboard.press('Escape');
    await page.getByLabel('Theme').selectOption('dark');
    await check(page,'dark-demo');
    await page.getByRole('link',{name:'MailFlow home'}).click();
    await expect(page.getByRole('link',{name:'Try live demo'})).toBeVisible();
    await check(page,'dark-home');
  });
}

// This fixture only runs against the disposable local server from playwright.config.ts.
// Every request for application data is fulfilled in this browser context.
async function workspace(page:Page){
  const {encode}=await import('next-auth/jwt');
  const user={name:'Test Writer',email:'writer@example.invalid',sub:'ui-test'};
  await page.context().addCookies([{
    name:'next-auth.session-token',url:'http://127.0.0.1:3521',
    value:await encode({token:user,secret:process.env.MAILFLOW_UI_TEST_KEY!,maxAge:300}),
  }]);
  const counts={SENT:11,SCHEDULED:4,FAILED:1,PAUSED:1};
  const items=['Design review notes','Schedule for next week','Quarterly feedback','Team workshop'].map((subject,i)=>({
    id:String(i+1),subject,recipient:'reader'+i+'@example.invalid',body:'<p>Message for review.</p>',status:'SCHEDULED',
    scheduledAt:new Date(Date.now()+(i+1)*3600000),attempts:0,starred:i===1,archived:false,
  }));
  await page.route('**/api/mail/**',async route=>{
    const url=new URL(route.request().url());
    const path=url.pathname.slice('/api/mail/'.length);
    const params=url.searchParams;
    const list={items,total:items.length,pageSize:25};
    const reply=(json:unknown)=>route.fulfill({json});
    if(path==='profile')return reply({slackConnected:false});
    if(path==='analytics')return reply({totals:counts,upcoming:items,
      days:Array.from({length:Number(params.get('days'))},(_,i)=>({
        day:new Date(2026,0,i+1,12).toISOString().slice(0,10),counts:{SENT:i%5,SCHEDULED: i%3,FAILED:i===2?1:0},
      }))});
    if(path==='campaigns')return reply({stats:counts,items:[{id:'1',name:'Product updates',createdAt:new Date(),counts}],total:1,pageSize:25});
    if(path==='campaigns/1')return reply(list);
    if(path==='emails'){
      if(params.get('query')||params.get('status')==='ARCHIVE')return reply({...list,total:0,items:[]});
      return reply(params.get('status')==='SENT'?{...list,items:items.map((row,i)=>({...row,status:i?'SENT':'FAILED'}))}:list);
    }
    if(path==='emails/1')return reply(items[0]);
    if(path==='preview')return reply({subject:'Meeting',body:'Message for review.'});
    if(path==='schedule')return reply({count:1});
    return route.abort();
  });
}

for(const viewport of sizes){
  test('Workspace '+viewport.width,async({page})=>{
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize(viewport);
    await page.goto('/signin?error=AccessDenied');
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
    await check(page,'sign-in');
    await workspace(page);
    await page.goto('/dashboard');
    await expect(page.getByText('Delivery activity')).toBeVisible();
    await check(page,'overview');
    await page.getByLabel('Chart range').selectOption('30');
    await expect(page.locator('.chart button')).toHaveCount(30);
    if(viewport.width<=900){
      await page.getByLabel('Open navigation').click();
      await check(page,'drawer');
    }
    await page.getByRole('button',{name:'Account settings'}).click();
    await check(page,'account');
    await page.getByLabel('Theme').selectOption('dark');
    await page.keyboard.press('Escape');
    await check(page,'overview-dark');
    await page.keyboard.press('Control+k');
    await check(page,'commands');
    await page.getByLabel('Find command').fill('scheduled');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Design review notes')).toBeVisible();
    await expect(page.getByLabel('Select page')).toBeVisible();
    await check(page,'scheduled');
    await page.getByLabel('Select page').check();
    await check(page,'bulk');
    await page.getByRole('button',{name:'delete',exact:true}).click();
    await check(page,'confirm');
    await page.keyboard.press('Escape');
    await page.getByLabel('Search emails').fill('unmatched');
    await expect(page.getByText('No matches')).toBeVisible();
    await check(page,'no-results');
    await page.getByText('Show all emails').click();
    await page.getByText('Design review notes').click();
    await expect(page.getByTitle('Email content')).toBeVisible();
    await expect(page.frameLocator('iframe[title="Email content"]').locator('body')).toHaveCSS('color','rgb(247, 245, 237)');
    await check(page,'reader');
    await page.getByText('Reschedule',{exact:true}).click();
    await check(page,'reschedule');
    await page.keyboard.press('Escape');
    await page.goto('/dashboard/campaigns');
    await page.getByText('Product updates').click();
    await expect(page.getByText('reader0@example.invalid')).toBeVisible();
    await check(page,'campaigns');
    await page.getByLabel('Filter recipients').selectOption('PAUSED');
    await page.goto('/dashboard/sent');
    await expect(page.getByText('Design review notes')).toBeVisible();
    await check(page,'sent');
    await page.goto('/dashboard/archive');
    await expect(page.getByText('Archive is empty')).toBeVisible();
    await check(page,'archive');
    if(viewport.width<=900)await page.getByLabel('Open navigation').click();
    await page.getByRole('button',{name:'Account settings'}).click();
    await page.getByLabel('Theme').selectOption('light');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Compose',exact:true}).click();
    await expect(page.getByLabel('Recipients',{exact:true})).toBeVisible();
    await check(page,'compose');
    await page.getByRole('button',{name:'Send now'}).click();
    await expect(page.getByText(/at least one recipient/)).toBeVisible();
    await page.getByLabel('Dismiss error').click();
    await page.getByLabel('Recipients',{exact:true}).fill('reader@example.invalid');
    await page.getByLabel('Recipients',{exact:true}).press('Enter');
    await page.getByLabel('Subject',{exact:true}).fill('Meeting');
    await page.getByRole('textbox',{name:'Message',exact:true}).fill('Message for review.');
    await page.getByText('Templates (0)').click();
    await page.getByLabel('Template name').fill('Meeting notes');
    await page.getByText('Save template',{exact:true}).click();
    await expect(page.getByText('Template saved.')).toBeVisible();
    await check(page,'templates-editor');
    await page.getByLabel('Choose delivery time').click();
    await page.getByText('In 1 minute').click();
    await check(page,'timing');
    await page.getByText('Set time').click();
    await page.getByRole('button',{name:'Preview',exact:true}).click();
    await expect(page.getByTitle('Personalized message')).toBeVisible();
    await expect(page.frameLocator('iframe[title="Personalized message"]').locator('body')).toHaveCSS('color','rgb(35, 37, 33)');
    await check(page,'preview');
    await page.keyboard.press('Escape');
    await page.getByLabel('Close composer').click();
    await expect(page.getByLabel('Compose email')).toHaveCount(0);
    await page.goto('/dashboard/drafts');
    await expect(page.getByText('Continue editing')).toBeVisible();
    await check(page,'drafts');
    await page.goto('/dashboard/templates');
    await expect(page.getByText('Meeting notes')).toBeVisible();
    await check(page,'templates');
    await page.getByText('Use template',{exact:true}).click();
    await page.locator('dialog').getByRole('button',{name:'Use template'}).click();
    await expect(page.getByLabel('Subject',{exact:true})).toHaveValue('Meeting');
    const request=page.waitForRequest('**/api/mail/schedule');
    await page.getByRole('button',{name:'Schedule email'}).click();
    expect((await request).postDataJSON()).toMatchObject({recipients:['reader@example.invalid'],subject:'Meeting'});
    await expect(page.getByText('Email queued for delivery.')).toBeVisible();
    await check(page,'success');
    expect(errors).toEqual([]);
  });
}

test('Small phone, reduced motion and recovery from a guest connection failure',async({page})=>{
  await page.setViewportSize({width:320,height:640});
  await page.emulateMedia({reducedMotion:'reduce',colorScheme:'dark'});
  await page.goto('/');
  await check(page,'home');
  await page.route('**/api/guest',route=>route.fulfill({status:503,json:{error:'Connection unavailable.'}}));
  await page.getByRole('link',{name:'Try live demo'}).click();
  await expect(page.getByText('Connection unavailable.',{exact:false})).toBeVisible();
  await check(page,'error');
  await page.route('**/api/guest',route=>route.fulfill({json:{limit:5,items:[],serverTime:Date.now(),expiresAt:Date.now()+100000}}));
  await page.getByText('Refresh',{exact:true}).click();
  await expect(page.getByText('5 of 5 tests left')).toBeVisible();
  await check(page,'retry');
});

test('CSV, nested dialogs, link editing and small-screen scheduling',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  await workspace(page);
  await page.goto('/dashboard');
  await expect(page.getByText('Delivery activity')).toBeVisible();
  await check(page,'small-overview');
  await page.getByRole('button',{name:'Compose',exact:true}).click();
  await page.locator('input[accept=".csv"]').setInputFiles('public/mailflow-contacts.csv');
  await expect(page.getByText(/new recipients imported/)).toBeVisible();
  await check(page,'csv');
  const editor=page.getByRole('textbox',{name:'Message',exact:true});
  await editor.fill('Read my message');
  await editor.press('Control+a');
  await page.getByRole('button',{name:'Add link'}).click();
  await page.getByLabel('Web address').fill('https://example.invalid');
  await page.getByLabel('Web address').press('Enter');
  await expect(editor.locator('a')).toHaveText('Read my message');
  await page.getByLabel('Schedule delivery').click();
  await page.keyboard.press('Escape');
  await expect(editor).toBeVisible();
  await page.getByLabel('Schedule delivery').click();
  await page.getByText('In 1 hour').click();
  await page.getByText('Set time').click();
  await check(page,'small-schedule');
  await page.getByLabel('Discard draft').click();
  await check(page,'small-discard');
  await page.keyboard.press('Escape');
  await expect(editor).toBeVisible();
});
