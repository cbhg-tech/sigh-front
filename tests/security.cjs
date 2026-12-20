// Run against dedicated local Firestore and Storage emulators after building Functions.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createRequire}=require('node:module');
const {test}=require('node:test');
const {initializeApp,deleteApp}=require('firebase/app');
const {connectFirestoreEmulator,getFirestore,getDoc,getDocs,collection,doc,updateDoc,setDoc,terminate}=require('firebase/firestore');
const projectId='demo-sigh';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host??'',/^127\.0\.0\.1:\d+$/);
process.env.GCLOUD_PROJECT=projectId;
process.env.FIREBASE_CONFIG=JSON.stringify({projectId,storageBucket:'demo-sigh.appspot.com'});
const backend=createRequire(require.resolve('../functions/package.json'));
const {sighData}=backend('./dist/index.js');
const db=backend('firebase-admin/firestore').getFirestore();
const call=(uid,action,input={})=>sighData.run({auth:uid?{uid,token:{email:uid+'@example.invalid'}}:undefined,data:{action,...input}});
const denied=fn=>assert.rejects(fn,{code:'permission-denied'});
test('Firestore and privileged operations',async t=>{
 const url='http://'+host;
 const reset=await fetch(url+'/emulator/v1/projects/demo-sigh/databases/(default)/documents',{method:'DELETE'});
 assert.ok(reset.ok);
 const rules=await fetch(url+'/emulator/v1/projects/demo-sigh:securityRules',{method:'PUT',body:JSON.stringify({rules:{files:[{name:'firestore.rules',content:readFileSync('firestore.rules','utf8')}]}})});
 assert.ok(rules.ok,await rules.text());
 const client=uid=>{
  const app=initializeApp({projectId,apiKey:'demo'},uid||'anonymous');
  const store=getFirestore(app);
  connectFirestoreEmulator(store,'127.0.0.1',Number(host.split(':')[1]),uid?{mockUserToken:{sub:uid}}:{});
  t.after(async()=>{await terminate(store);await deleteApp(app)});
  return store;
 };
 t.after(()=>db.terminate());
 const seed={
 'public/teams':{list:[]},'public/totalizer':{athletes:1,transfers:0},
 'public/configs':{transferPeriodBegin:new Date(0),transferPeriodEnd:new Date(Date.now()+60000)},
 'teams/a':{name:'A',federationId:'f',usersList:['u'],teamDocument:'private'},
 'teams/b':{name:'B',federationId:'g',usersList:[]},
 };
 for(const [key,role,relatedId] of [['u','USER','a'],['v','USER','b'],['ca','ADMINCLUBE','a'],['cb','ADMINCLUBE','b'],['fa','ADMINFEDERACAO','f'],['fb','ADMINFEDERACAO','g'],['root','ADMIN','central'],['disabled','ADMIN','central']]){
 seed['users/'+key]={role,relatedId,status:key==='disabled'?'Inativo':'Ativo',name:key,document:'private',athleteProfile:{hospitalData:'private',registerNumber:1}};
 }
 await Promise.all(Object.entries(seed).map(([key,data])=>db.doc(key).set(data)));
 const anon=client(),u=client('u'),ca=client('ca'),cb=client('cb'),fa=client('fa'),fb=client('fb'),root=client('root'),disabled=client('disabled');
 await t.test('public signup list only, scoped records, no self-promotion',async()=>{
 assert.ok((await getDoc(doc(anon,'public/teams'))).exists());
 for(const path of ['users/u','teams/a','secret/x','public/configs','unknown/x','transfers/x','userApproval/x','partnerProject/x','technicalComittee/x','federations/f'])await denied(getDoc(doc(anon,path)));
 for(const c of [u,ca,fa,root])assert.ok((await getDoc(doc(c,'users/u'))).exists());
 for(const c of [cb,fb,disabled])await denied(getDoc(doc(c,'users/u')));
 await denied(getDocs(collection(u,'users')));
 await denied(setDoc(doc(u,'users/new'),{role:'ADMIN'}));
 for(const field of ['role','status','relatedId','transfering','athleteProfile.registerNumber'])await denied(updateDoc(doc(u,'users/u'),{[field]:'ADMIN'}));
 await denied(updateDoc(doc(ca,'teams/a'),{federationId:'g'}));
 await updateDoc(doc(u,'users/u'),{'athleteProfile.phone':'123'});
 await assert.rejects(call(null,'feed'),{code:'unauthenticated'});
 await denied(call('disabled','athletes'));
 });
 await t.test('minimal projections and private details',async()=>{
 for(const action of ['athletes','teams','athlete','team']){
 const result=await call('v',action,{id:action==='team'?'a':'u'});
 assert.ok(!JSON.stringify(result).includes('"private"'));
 }
 for(const uid of ['ca','fa','u','root'])assert.equal((await call(uid,'athlete',{id:'u'})).document,'private');
 for(const uid of ['cb','fb'])assert.equal((await call(uid,'athlete',{id:'u'})).document,undefined);
 });
 await t.test('registration and ordered approvals',async()=>{
 const input={name:'Test',document:'123.456.789-00',relatedId:'a',birthDate:'2000-01-01',role:'ADMIN',status:'Ativo'};
 await call('new','register',input);
 await assert.rejects(call('dup','register',input),{code:'already-exists'});
 const user=db.doc('users/new');
 assert.equal((await user.get()).get('role'),'USER');
 assert.equal((await user.get()).get('status'),'Pendente');
 await denied(call('new','athletes'));
 await denied(call('v','athlete',{id:'new'}));
 assert.equal((await call('cb','approvals')).length,0);
 const review=uid=>call(uid,'reviewAthlete',{approved:true,id:'new'});
 for(const uid of ['root','cb','fa'])await denied(review(uid));
 for(const uid of ['ca','fa','root'])await review(uid);
 await denied(review('root'));
 assert.equal((await user.get()).get('status'),'Ativo');
 });
 await t.test('transfer feed excludes receipts, decisions restricted to each step',async()=>{
 const request={id:'move',destinationTeamId:'b',transferData:'2026-12-01',obs:'private',documents:{cbhgPaymentVoucher:'https://firebasestorage.googleapis.com/v0/b/demo-sigh.appspot.com/o/athletes%2Fu%2Ftransfers%2Fmove%2FcbhgPaymentVoucher?token=private'}};
 await call('u','requestTransfer',request);
 await denied(call('v','transfer',{id:'move'}));
 await denied(getDoc(doc(u,'transfers/move')));
 const feed=await call('v','feed');
 assert.equal(feed.length,1);
 assert.ok(!JSON.stringify(feed).includes('"private"'));
 const review=uid=>call(uid,'reviewTransfer',{approved:true,id:'move',obs:'ok'});
 await denied(review('cb'));
 for(const uid of ['ca','cb','fa','fb','root'])await review(uid);
 await denied(review('root'));
 await denied(getDoc(doc(ca,'users/u')));
 assert.ok((await getDoc(doc(cb,'users/u'))).exists());
 });
 await t.test('report, reopen, timestamps and client edits',async()=>{
 const report=await call('cb','report');
 assert.deepEqual(report.map(r=>r.id).sort(),['u','v']);
 assert.equal(report.find(r=>r.id==='u').document,'private');
 await denied(call('u','report'));
 assert.ok(!(await call('ca','report')).some(r=>r.id==='u'));
 const transfer=await call('u','transfer',{id:'move'});
 assert.equal(typeof transfer.updatedAt.seconds,'number');
 await db.doc('users/r').set({role:'USER',relatedId:'b',status:'Rejeitado',name:'r'});
 await db.doc('userApproval/r').set({teamId:'b',status:'Rejeitado',teamApproved:false,federationApproved:false,cbhgApproved:false,log:[]});
 await denied(call('v','reopenApproval'));
 await call('r','reopenApproval');
 assert.equal((await db.doc('userApproval/r').get()).get('status'),'Pendente');
 await updateDoc(doc(cb,'users/u'),{photoUrl:'x',updatedAt:new Date()}).then(()=>assert.fail('foreign photo'),()=>{});
 const owner=client('u2');
 await db.doc('users/u2').set({role:'USER',relatedId:'b',status:'Ativo',name:'u2',athleteProfile:{}});
 await updateDoc(doc(owner,'users/u2'),{photoUrl:'x',updatedAt:new Date()});
 await denied(updateDoc(doc(owner,'users/u2'),{id:'u2',photoUrl:'y'}));
 await db.doc('public/teams').set({list:[{id:'b',name:'Old',federationId:'g'}]});
 await updateDoc(doc(cb,'teams/b'),{name:'New',updatedAt:new Date()});
 await call('cb','syncOrganization',{type:'teams',id:'b'});
 assert.equal((await db.doc('public/teams').get()).get('list')[0].name,'New');
 await denied(call('ca','syncOrganization',{type:'teams',id:'b'}));
 });
 await t.test('private files open only for authorized callers',async()=>{
 const bucket=backend('firebase-admin/storage').getStorage().bucket();
 const save=(path,body)=>bucket.file(path).save(Buffer.from(body),{contentType:'application/pdf'});
 await save('athletes/u/documents/noc','noc-bytes');
 await save('athletes/u/transfers/move/cbhgPaymentVoucher','receipt');
 await save('teams/b/private/teamDocument','team-doc');
 await save('federations/g/private/federationDocument','fed-doc');
 await db.doc('users/u').update({'athleteProfile.documents':{noc:'athletes/u/documents/noc'}});
 // Old records keep a download link; the backend resolves it to the same path.
 await db.doc('transfers/move').update({'documents.cbhgPaymentVoucher':'https://firebasestorage.googleapis.com/v0/b/demo-sigh.appspot.com/o/athletes%2Fu%2Ftransfers%2Fmove%2FcbhgPaymentVoucher?alt=media&token=old'});
 await db.doc('teams/b').update({teamDocument:'teams/b/private/teamDocument'});
 await db.doc('federations/g').set({name:'G',federationDocument:'federations/g/private/federationDocument'});
 const open=(uid,kind,id,field)=>call(uid,'file',{kind,id,field});
 const body=async(...args)=>Buffer.from((await open(...args)).data,'base64').toString();
 // u moved to club b (federation g) in the transfer test.
 for(const uid of ['u','cb','fb','root'])assert.equal(await body(uid,'athlete','u','noc'),'noc-bytes');
 for(const uid of ['v','ca','fa'])await denied(open(uid,'athlete','u','noc'));
 for(const uid of ['u','ca','cb','fa','fb','root'])assert.equal(await body(uid,'transfer','move','cbhgPaymentVoucher'),'receipt');
 await denied(open('v','transfer','move','cbhgPaymentVoucher'));
 for(const uid of ['cb','fb','root'])assert.equal(await body(uid,'team','b','teamDocument'),'team-doc');
 for(const uid of ['ca','fa','v'])await denied(open(uid,'team','b','teamDocument'));
 for(const uid of ['fb','root'])assert.equal(await body(uid,'federation','g','federationDocument'),'fed-doc');
 for(const uid of ['fa','cb','v'])await denied(open(uid,'federation','g','federationDocument'));
 // A record may not point at another record's file.
 await db.doc('users/v').update({'athleteProfile.documents':{noc:'athletes/u/documents/noc'}});
 await denied(open('v','athlete','v','noc'));
 await assert.rejects(open('root','athlete','u','unknown'),{code:'invalid-argument'});
 await assert.rejects(open('root','athlete','u','medicalCertificate'),{code:'not-found'});
 });
});
