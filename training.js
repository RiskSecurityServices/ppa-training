'use strict';
const root=document.querySelector('#screen'), notice=document.querySelector('#notice'), logout=document.querySelector('#logout');
const db=window.supabase?.createClient('https://wbawhzgswkwtyzvxyugb.supabase.co','sb_publishable_6ArikOdJbw-N36WAw7t_AA_bE0V4TG5');
let profile=null, data={}, busy=false, checking=false;
const expiredMessage="Votre session a expiré ou a été révoquée. Veuillez vous reconnecter.";
let recoveryPending=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
if(db)db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recoveryPending=true;setTimeout(()=>recovery(),0);}});
const el=(tag,txt,parent=root)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;parent.append(n);return n};
const section=(title,parent=root)=>{let s=el('section',null,parent);el('h2',title,s);return s};
const msg=(t='')=>{notice.textContent=t;notice.hidden=!t;if(t){notice.setAttribute('role','status');notice.scrollIntoView({block:'nearest',behavior:'smooth'});}};
const run=async fn=>{if(busy)return;busy=true;msg();try{if(profile&&!recoveryPending&&!(await checkSession()))return;await fn()}catch(e){if(profile&&!recoveryPending){try{if(!(await checkSession()))return}catch{}}msg(e.message||String(e))}finally{busy=false}};
const button=(p,t,fn,primary=false)=>{let b=el('button',t,p);b.type='button';if(primary)b.className='primary';b.onclick=()=>run(fn);return b};
const field=(p,t,type='text')=>{let l=el('label',t,p),i=el(type==='textarea'?'textarea':'input',null,l);if(type!=='textarea')i.type=type;return i};
const select=(p,t,items)=>{let l=el('label',t,p),s=el('select',null,l);for(let [v,n] of items){let o=el('option',n,s);o.value=v}return s};
const unwrap=async promise=>{let {data,error}=await promise;if(error)throw Error(error.message);return data};
const rpc=(name,args)=>unwrap(db.rpc(name,args));const rows=t=>unwrap(db.from(t).select('*'));
const name=p=>p?`${p.first_name} ${p.last_name}`:'Agent';const date=d=>d?new Date(d).toLocaleString('fr-CH'):'Sans échéance';const iso=i=>i.value?new Date(i.value).toISOString():null;
const status=t=>({in_progress:'En cours',submitted:'À corriger',graded:'Validé'}[t]||t);
const title=a=>data.questionnaires?.find(q=>q.id===a.questionnaire_id)?.title||'Questionnaire attribué';
const person=id=>name(data.profiles?.find(p=>p.id===id));
async function expireSession(){
 profile=null;data={};login();msg(expiredMessage);
 try{await db.auth.signOut({scope:'local'})}catch{}
}
async function checkSession(){
 const {session}=await unwrap(db.auth.getSession());
 if(!session){await expireSession();return false;}
 const valid=await unwrap(db.rpc('has_valid_session'));
 if(valid!==true){await expireSession();return false;}
 return true;
}
async function monitorSession(){
 if(!profile||busy||checking||recoveryPending)return;
 checking=true;
 try{await checkSession()}catch{/* A temporary network failure is not a revocation. */}finally{checking=false;}
}
function login(){profile=null;data={};logout.hidden=true;root.replaceChildren();let s=section('Connexion');let email=field(s,'Adresse e-mail','email'),pw=field(s,'Mot de passe','password');email.autocomplete='username';pw.autocomplete='current-password';button(s,'Se connecter',async()=>{await unwrap(db.auth.signInWithPassword({email:email.value.trim(),password:pw.value}));pw.value='';await boot()},true);el('p','Compte fourni par la direction.',s);let a=el('a','Accéder à la révision PPA',s);a.href='ppa.html'}
function recovery(){root.replaceChildren();logout.hidden=true;let s=section('Définir un nouveau mot de passe');let p=field(s,'Nouveau mot de passe','password'),c=field(s,'Confirmer le mot de passe','password');p.autocomplete=c.autocomplete='new-password';button(s,'Enregistrer le nouveau mot de passe',async()=>{if(p.value.length<12)throw Error('Utilisez au moins 12 caractères.');if(p.value!==c.value)throw Error('Les mots de passe ne correspondent pas.');await unwrap(db.auth.updateUser({password:p.value}));p.value=c.value='';await unwrap(db.auth.signOut());recoveryPending=false;login();msg('Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.');},true);}
async function boot(){let {session}=await unwrap(db.auth.getSession());if(recoveryPending&&session){recovery();return}if(!session){login();return}if(!(await checkSession()))return;profile=await unwrap(db.from('profiles').select('*').eq('id',session.user.id).maybeSingle());if(!profile?.active||!['admin','agent'].includes(profile.role)){await db.auth.signOut({scope:'local'});login();throw Error('Compte non autorisé ou inactif.')}logout.hidden=false;if(profile.role==='agent'&&profile.must_change_password===true){await account(true);return}await dashboard()}
async function load(){let tables=['assignments','attempts','results'];if(profile.role==='admin')tables.push('profiles','questionnaires','questions','answers');let values=await Promise.all(tables.map(rows));data=Object.fromEntries(tables.map((t,i)=>[t,values[i]]));}
function shell(){root.replaceChildren();el('h2',`Bonjour ${name(profile)}`);let n=el('nav');button(n,'Tableau de bord',dashboard);let a=el('a','Révision PPA / examens blancs',n);a.href='ppa.html';if(profile.role==='admin'){button(n,'Agents',agents);button(n,'Questionnaires',questionnaires);button(n,'Attributions',assignments);button(n,'Corrections',corrections);button(n,'Résultats / exports',results)}else{button(n,'Mes examens',agentExams);button(n,'Mes résultats',results)}button(n,'Mon compte',account)}
async function account(required=false){
 if(required){root.replaceChildren();data={};el('h2',`Bonjour ${name(profile)}`);}else{shell();}
 let s=section(required?'Changement obligatoire du mot de passe':'Mon compte');
 if(required)el('p','Pour accéder à votre espace de formation, remplacez votre mot de passe provisoire par un nouveau mot de passe personnel.',s);
 let {user}=await unwrap(db.auth.getUser());
 el('p',name(profile),s);el('p',user.email,s);
 let current=field(s,required?'Mot de passe provisoire':'Mot de passe actuel','password'),p=field(s,'Nouveau mot de passe','password'),c=field(s,'Confirmer le nouveau mot de passe','password');
 current.autocomplete='current-password';p.autocomplete=c.autocomplete='new-password';
 button(s,required?'Enregistrer mon nouveau mot de passe':'Modifier mon mot de passe',async()=>{
 if(!current.value)throw Error('Saisissez votre mot de passe actuel.');
 if(p.value.length<12||new TextEncoder().encode(p.value).length>72)throw Error('Mot de passe : 12 caractères minimum, 72 octets maximum.');
 if(p.value!==c.value)throw Error('Les mots de passe ne correspondent pas.');
 if(p.value===current.value)throw Error('Choisissez un mot de passe différent.');
 await unwrap(db.auth.signInWithPassword({email:user.email,password:current.value}));
 await unwrap(db.auth.updateUser({password:p.value}));
 current.value=p.value=c.value='';
 if(required){let updated=await unwrap(db.from('profiles').select('must_change_password').eq('id',user.id).single());if(updated.must_change_password!==false)throw Error('Mot de passe modifié, mais compte encore bloqué. Contactez la direction.');}
 await unwrap(db.auth.signOut());data={};login();msg('Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.');
 },true);
}
async function dashboard(){await load();shell();let g=el('div');g.className='grid';for(let [t,v] of [['Examens attribués',data.assignments.length],['En attente de correction',data.attempts.filter(t=>t.status==='submitted').length],['Résultats validés',data.results.length]]){let s=section(t,g);el('h1',v,s)}if(profile.role==='agent')renderAgent();else{let s=section('Direction');button(s,'Corriger les examens',corrections,true);button(s,'Attribuer un examen',assignments)}}
async function agentExams(){await load();shell();renderAgent()}
function renderAgent(){let s=section('Mes examens officiels');if(!data.assignments.length)el('p','Aucun examen attribué.',s);for(let a of data.assignments){let t=data.attempts.filter(t=>t.assignment_id===a.id),c=el('section',null,s);el('h3',title(a),c);el('p',`Échéance : ${date(a.due_date)} • ${t.length}/${a.max_attempts} tentative(s)`,c);for(let x of t)el('p',`${date(x.started_at)} — ${status(x.status)}`,c);if((!a.due_date||new Date(a.due_date)>=new Date())&&(t.some(x=>x.status==='in_progress')||t.length<a.max_attempts)&&!t.some(x=>x.status==='submitted'))button(c,t.some(x=>x.status==='in_progress')?'Reprendre':'Commencer',()=>exam(a),true)}}
async function exam(a){if(!confirm('Ouvrir la tentative officielle ? Les réponses non envoyées restent uniquement dans cette page.'))return;let id=await rpc('start_exam',{p_assignment_id:a.id}),qs=await rpc('get_exam_questions',{p_attempt_id:id});shell();let s=section(title(a)),answers={};el('p','Sélectionnez toutes les réponses pertinentes. Envoyez votre examen lorsque vous avez terminé.',s);for(let q of qs){let c=el('section',null,s);el('h3',`${q.position}. ${q.question_text}`,c);el('small',`${q.points} point(s)`,c);if(q.question_type==='qcm'){answers[q.question_id]=[];q.options.forEach((o,i)=>{let l=el('label',null,c),input=el('input',null,l);input.type='checkbox';l.append(document.createTextNode(' '+o));input.onchange=()=>{answers[q.question_id]=Array.from(c.querySelectorAll('input')).flatMap((x,j)=>x.checked?[j]:[])}})}else{let input=field(c,'Votre réponse','textarea');answers[q.question_id]='';input.oninput=()=>answers[q.question_id]=input.value}}button(s,'Envoyer définitivement',async()=>{if(!confirm('Confirmer l’envoi définitif ?'))return;await rpc('submit_exam',{p_attempt_id:id,p_answers:answers});await dashboard();msg('Examen transmis pour correction.')},true)}
async function agents(){await load();shell();let s=section('Gestion des agents');for(let p of data.profiles.filter(p=>p.role==='agent')){let c=el('section',null,s);el('strong',name(p),c);el('p',p.active?'Actif':'Inactif',c);button(c,p.active?'Désactiver':'Activer',async()=>{await rpc('set_agent_status',{p_agent_id:p.id,p_active:!p.active});await agents()})}let create=section('Créer un nouvel agent');
el('p','Le compte de connexion et le profil Risk Training seront créés automatiquement.',create);
let firstNew=field(create,'Prénom'),lastNew=field(create,'Nom'),emailNew=field(create,'Adresse e-mail','email'),pwNew=field(create,'Mot de passe provisoire','password');
firstNew.autocomplete='off';lastNew.autocomplete='off';emailNew.autocomplete='off';pwNew.autocomplete='new-password';pwNew.minLength=12;
el('small','12 caractères minimum, 72 octets maximum. Transmettez le mot de passe de manière sécurisée.',create);
let showLabel=el('label',null,create),show=el('input',null,showLabel);show.type='checkbox';showLabel.append(document.createTextNode(' Afficher le mot de passe'));show.onchange=()=>pwNew.type=show.checked?'text':'password';
let activeLabel=el('label',null,create),activeNew=el('input',null,activeLabel);activeNew.type='checkbox';activeNew.checked=true;activeLabel.append(document.createTextNode(' Compte actif'));
let createButton=button(create,'Créer l’agent',async()=>{
let first_name=firstNew.value.trim(),last_name=lastNew.value.trim(),email=emailNew.value.trim().toLowerCase(),password=pwNew.value;
if(!first_name||!last_name||!email||!password)throw Error('Tous les champs sont obligatoires.');
if(!emailNew.checkValidity())throw Error('Adresse e-mail invalide.');
if(password.length<12||new TextEncoder().encode(password).length>72)throw Error('Mot de passe : 12 caractères minimum, 72 octets maximum.');
createButton.disabled=true;
try{
let {session}=await unwrap(db.auth.getSession());if(!session)throw Error('Connexion obligatoire.');
let {data:created,error}=await db.functions.invoke('create-agent',{headers:{Authorization:'Bearer '+session.access_token},body:{first_name,last_name,email,password,active:activeNew.checked}});
if(error){let detail;try{detail=await error.context?.json()}catch{}throw Error(detail?.error||error.message||'Création impossible.');}
if(!created?.success)throw Error(created?.error||'Création non confirmée. Vérifiez la liste des agents avant de réessayer.');
pwNew.value='';
try{await agents();let confirmation=el('p','Agent créé avec succès : '+first_name+' '+last_name+'.',root.querySelector('section')||root);confirmation.setAttribute('role','status');msg(confirmation.textContent);}catch{msg('Agent créé avec succès. Actualisez la liste des agents.');}
}finally{createButton.disabled=false;}
},true);
let f=section('Associer un compte Supabase existant');el('p','Créer d’abord le compte dans Authentication > Users, puis copier son UID.',f);let uid=field(f,'UID'),first=field(f,'Prénom'),last=field(f,'Nom');button(f,'Créer le profil',async()=>{await rpc('register_agent_profile',{p_user_id:uid.value.trim(),p_first_name:first.value,p_last_name:last.value});await agents()},true)}
async function questionnaires(){await load();shell();let s=section('Questionnaires');for(let q of data.questionnaires){let c=el('section',null,s);el('h3',q.title,c);el('p',`${q.active?'Actif':'Inactif'} • Seuil ${q.passing_score}%`,c);for(let x of data.questions.filter(x=>x.questionnaire_id===q.id).sort((a,b)=>a.position-b.position))el('p',`${x.position}. ${x.question_text} (${x.points} pt)`,c)}}
async function assignments(){await load();shell();let s=section('Attribuer un examen'),p=select(s,'Agent',data.profiles.filter(p=>p.role==='agent'&&p.active).map(p=>[p.id,name(p)])),q=select(s,'Questionnaire',data.questionnaires.filter(q=>q.active).map(q=>[q.id,q.title])),d=field(s,'Échéance (facultative)','datetime-local');button(s,'Attribuer',async()=>{if(!p.value||!q.value)throw Error('Sélectionner un agent et un questionnaire actif.');await rpc('assign_exam',{p_agent_id:p.value,p_questionnaire_id:q.value,p_due_date:iso(d),p_max_attempts:1});await assignments()},true);for(let a of data.assignments){let c=el('section',null,s);el('h3',`${person(a.agent_id)} — ${title(a)}`,c);el('p',`${data.attempts.filter(t=>t.assignment_id===a.id).length}/${a.max_attempts} tentative(s) • ${date(a.due_date)}`,c);let nd=field(c,'Nouvelle échéance (facultative)','datetime-local');button(c,'Autoriser une tentative supplémentaire',async()=>{if(confirm('Autoriser une tentative supplémentaire ?')){await rpc('allow_extra_attempt',{p_assignment_id:a.id,p_new_due_date:iso(nd)});await assignments()}})}}
async function corrections(){await load();shell();let s=section('Examens à corriger');let ts=data.attempts.filter(t=>t.status==='submitted');if(!ts.length)el('p','Aucun examen en attente.',s);for(let t of ts){let a=data.assignments.find(a=>a.id===t.assignment_id);button(s,`${person(a.agent_id)} — ${title(a)}`,()=>correction(t.id))}}
async function correction(id){await load();shell();let s=section('Correction de l’examen'),as=data.answers.filter(a=>a.attempt_id===id).sort((a,b)=>data.questions.find(q=>q.id===a.question_id).position-data.questions.find(q=>q.id===b.question_id).position);for(let a of as){let q=data.questions.find(q=>q.id===a.question_id),c=el('section',null,s);el('h3',`${q.position}. ${q.question_text}`,c);let format=v=>Array.isArray(v)&&q.question_type==='qcm'?v.map(i=>q.options?.[i]??i).join(' ; '):typeof v==='string'?v:JSON.stringify(v);el('p','Réponse : '+format(a.answer),c);if(q.correct_answers!=null)el('p','Référence : '+format(q.correct_answers),c);el('p',`Points : ${a.points_awarded??'À corriger'} / ${q.points}`,c);if(q.question_type!=='qcm'||q.correct_answers==null){let p=field(c,'Points','number');p.min=0;p.max=q.points;p.step=1;p.value=a.points_awarded??'';let m=field(c,'Commentaire','textarea');m.value=a.instructor_comment??'';button(c,'Enregistrer la note',async()=>{if(p.value===''||!Number.isInteger(Number(p.value)))throw Error('Saisir un nombre entier.');await rpc('grade_answer',{p_answer_id:a.id,p_points:Number(p.value),p_comment:m.value});msg('Note enregistrée.');})}}let comment=field(s,'Commentaire final','textarea');button(s,'Valider définitivement',async()=>{if(confirm('Valider définitivement le résultat ?')){await rpc('finalize_exam',{p_attempt_id:id,p_comment:comment.value});await corrections();msg('Résultat validé.')}},true)}
async function results(){await load();shell();let s=section('Résultats validés'),headers=['Agent','Questionnaire','Score (%)','Résultat','Date de validation','Commentaire'],records=data.results.map(r=>{let t=data.attempts.find(t=>t.id===r.attempt_id),a=data.assignments.find(a=>a.id===t?.assignment_id);return [profile.role==='admin'?person(a?.agent_id):name(profile),a?title(a):'Examen',r.score,r.passed?'Réussi':'Échec',date(r.validated_at),r.comment||'']});let wrap=el('div',null,s);wrap.className='scroll';let table=el('table',null,wrap),tr=el('tr',null,el('thead',null,table));headers.forEach(h=>el('th',h,tr));let body=el('tbody',null,table);records.forEach(r=>{let tr=el('tr',null,body);r.forEach(v=>el('td',v,tr))});button(s,'Imprimer / PDF',()=>window.print());button(s,'Exporter CSV (Excel)',()=>{let quote=v=>'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';let blob=new Blob(['\ufeff'+[headers,...records].map(r=>r.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='risk-resultats.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)})}
logout.onclick=()=>run(async()=>{await unwrap(db.auth.signOut());data={};login()});if(db)run(boot);else msg('Connexion indisponible : bibliothèque Supabase non chargée.');
if(db){setInterval(monitorSession,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)monitorSession()});window.addEventListener('focus',monitorSession);}
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});