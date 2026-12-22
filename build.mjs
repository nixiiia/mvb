import { readFile, writeFile, access } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = dirname(fileURLToPath(import.meta.url));
const event = JSON.parse(await readFile(resolve(root, 'content.json'), 'utf8'));
const template = await readFile(resolve(root, event.demo ? 'src/presence.html' : 'src/page.html'), 'utf8');
const glassScript = await readFile(resolve(root,'glass.js'),'utf8');
function requireText(value, key) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Заполните поле ' + key);
}
for (const key of ['theme','accent','summary','topicHeading','topic','speaker','role','portrait','city','street','arrival','albumTitle','albumDate','telegram','albumUrl','datetime']) {
  requireText(event[key], key);
}
if (typeof event.demo !== 'boolean') throw new Error('demo должно быть true или false');
if (event.metro != null && typeof event.metro !== 'string') throw new Error('Укажите станцию метро текстом');
for (const key of ['program','photos','faq']) {
  if (!Array.isArray(event[key]) || !event[key].length) throw new Error('Заполните раздел ' + key);
}
for (const [key,length] of [['program',3],['faq',2]]) {
  event[key].forEach((row,i) => {
    if (!Array.isArray(row) || row.length!==length) throw new Error('Неполная строка '+key+' '+(i+1));
    row.forEach(value=>requireText(value,key+' '+(i+1)));
  });
}
event.photos.forEach((photo,i) => {
  for(const key of ['src','alt','caption']) requireText(photo?.[key],'photos['+i+'].'+key);
  for(const key of ['width','height']) {
    if(!Number.isSafeInteger(photo[key]) || photo[key]<1) throw new Error('Проверьте размер photos['+i+'].'+key);
  }
});
event.metrikaId ??= '';
const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function url(value) {
  const link = new URL(value);
  if (link.protocol !== 'https:') throw new Error('Нужна ссылка https: ' + value);
  return escape(link.href);
}
function asset(value) {
  if (!/^assets\/[\p{L}\p{N} _./-]+$/u.test(value) || value.includes('..')) throw new Error('Проверьте путь к изображению: ' + value);
  return escape(value);
}
for (const file of [event.portrait, ...event.photos.map(photo => photo.src)]) {
  asset(file);
  await access(resolve(root, file));
}
const start = new Date(event.datetime);
if (!Number.isFinite(start.getTime()) || !/(Z|[+-]\d\d:\d\d)$/.test(event.datetime)) throw new Error('Нужна дата и время с часовым поясом');
if (![event.lat,event.lon].every(Number.isFinite) || Math.abs(event.lat)>90 || Math.abs(event.lon)>180) throw new Error('Проверьте координаты');
if (event.metrikaId && !/^[1-9]\d*$/.test(String(event.metrikaId))) throw new Error('Нужен числовой номер счётчика');
const date = opts => new Intl.DateTimeFormat('ru-RU', {timeZone:'Europe/Moscow', ...opts}).format(start);
const icon = (id) => '<svg class="icon" aria-hidden="true"><use href="#i-' + id + '"></use></svg>';
const programIcons = new Set(['music','prayer','book','cup','people']);
function accordion(title, desc, id, group, open, mark='') {
  return '<details class="fold" name="'+group+'"'+(open?' open':'')+'><summary>'+mark+'<span>'+escape(title)+'</span><span class="plus" aria-hidden="true"></span></summary><div class="fold-body" id="'+id+'"><p>'+escape(desc)+'</p></div></details>';
}
const vars = Object.fromEntries(['theme','accent','summary','topicHeading','topic','speaker','role','datetime','city','street','arrival','albumTitle','albumDate','metrikaId'].map(key => [key,escape(event[key])]));
Object.assign(vars, {
  waves:Array.from({length:29},(_,i)=>{
    const a=i/28;
    const path='M0 109 C115 '+(165-125*a)+' 123 '+(-55+305*a)+' 260 98 S405 '+(170-154*a)+' 520 89';
    return '<path d="'+path+'" stroke-width="'+(i%7===0?1.5:.7)+'" opacity="'+(.3+.5*a)+'"/>';
  }).join(''),
  heroTheme:escape(event.theme.replace(/\s+([—–])$/u, '\u00a0$1')),
  admission:event.admission ? '<span class="entry-note">'+escape(event.admission)+'</span>' : '',
  metroStop:event.metro?.trim() ? '<div class="stop"><span class="stop-symbol" aria-hidden="true">М</span><div><span>Ближайшее метро</span><strong>'+escape(event.metro.trim())+'</strong></div></div>' : '',
  dateLabel:escape(date({day:'numeric',month:'long'})), weekday:escape(date({weekday:'long'})),
  time:escape(date({hour:'2-digit',minute:'2-digit',hourCycle:'h23'})), portrait:asset(event.portrait),
  telegram:url(event.telegram), albumUrl:url(event.albumUrl),
  archiveWidth:event.photos[0].width, archiveHeight:event.photos[0].height, archivePhoto:asset(event.photos[0].src), archiveAlt:escape(event.photos[0].alt), archiveCaption:escape(event.photos[0].caption),
  demo:event.demo?'<span class="demo-note">Демонстрационный выпуск</span>':'',
  demoGlass:event.demo?' data-glass="clear"':'',
  glassVersion:createHash('sha256').update(glassScript.replace(/\r\n/g,'\n')).digest('hex').slice(0,10),
  route:url('https://yandex.ru/maps/?rtext=~'+event.lat+','+event.lon+'&rtt=pd'),
  map:url('https://yandex.ru/map-widget/v1/?ll='+event.lon+'%2C'+event.lat+'&z=16&pt='+event.lon+'%2C'+event.lat+'%2Cpm2grm'),
  program:event.program.map(([type,title,desc],i)=>accordion(title,desc,'program-'+i,'program',type==='book','<span class="order" aria-hidden="true">'+String(i+1).padStart(2,'0')+'</span>'+icon(programIcons.has(type)?type:'book'))).join('\n'),
  faq:event.faq.map(([title,desc],i)=>accordion(title,desc,'answer-'+i,'faq',i===0)).join('\n'),
  photos:event.photos.map((p,i)=>'<figure class="photo'+(p.height>p.width?' portrait':'')+'"><a href="'+asset(p.src)+'" class="photo-link" data-photo="'+i+'" aria-label="Увеличить фото: '+escape(p.caption)+'"><img src="'+asset(p.src)+'" width="'+Number(p.width)+'" height="'+Number(p.height)+'" loading="lazy" decoding="async" alt="'+escape(p.alt)+'"><span class="zoom" aria-hidden="true">'+icon('expand')+'</span></a><figcaption>'+escape(p.caption)+'</figcaption></figure>').join('\n')
});
let page = template;
if (event.demo) {
  requireText(event.speakerGenitive, 'speakerGenitive');
  const {program, photos, theme, accent, datetime, city, street, telegram, speaker} = event;
  const symbol = id => '<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>';
  page = template.replace(/\[icon:([a-z-]+)\]/g, (_, id) => symbol(id));
  Object.assign(vars, {
    firstLine: escape(theme.replace(/\s*—$/, '')),
    dayName: vars.weekday[0].toUpperCase()+vars.weekday.slice(1),
    speakerGenitive: escape(event.speakerGenitive),
    shortStreet: escape(street.replace(/^проспект /, 'пр-т ')),
    metro: escape(event.metro ?? ''),
    steps: program.map(([, title], i) => '<button data-step="'+i+'" aria-pressed="'+(i===0)+'"><span>0'+(i+1)+'</span>'+escape(title)+symbol('up')+'</button>').join(''),
    faq: event.faq.map(([title, body]) => '<details><summary>'+escape(title)+symbol('plus')+'</summary><p>'+escape(body)+'</p></details>').join(''),
    config: JSON.stringify({program, photos, theme: theme+' '+accent, datetime, city, street, telegram, speaker}).replaceAll('<','\\u003c')
  });
}
const html=page.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
  if (!(key in vars)) throw new Error('Неизвестное поле в шаблоне: '+key);
  return vars[key];
});
await writeFile(resolve(root,'index.html'),html);
console.log('Готово: index.html');
