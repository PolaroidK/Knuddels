// Wunschstatus: eigene Plätze nur aus Firebase, fremde Texte privat.
const test=require('node:test'),assert=require('node:assert/strict');const {setup}=require('../../hilfen/zentrale.fixture.cjs');
function submit(f,u,s,id,text){f.h.event(u,s,'mw:wish.submit',{submissionId:id,text});f.h.advance(10000);const post=f.posts.at(-1),row=post.body.wishSubmissions[0];f.finish(post,{wishReceipts:[{submissionId:row.submissionId,accepted:true,state:'queued',position:9,error:null}]});return row;}
test('Historische Endbelege und verworfene Wünsche werden niemals als Gespielt umgedeutet',()=>{
 const f=setup(),h=f.h,u=h.user(3,'Hörer'),session=h.open(u);require('../../hilfen/wuensche.fixture.cjs').seed(h,[{text:'Privates Original erhalten'}]);f.finish();h.advance(10000);const query=f.posts.at(-1).body.ownWishQueries[0];
 f.finish(undefined,{ownWishStatuses:[{submissionId:query.submissionId,state:'done',position:null,wishRevision:1}]});
 assert.equal(h.state(u,session).wishPositions.lastOutcome,'closed');assert.equal(h.runtime.loadWishes().items[0].text,'Privates Original erhalten');
 const newer=submit(f,u,session,'discarded','Technisch verworfen');h.advance(10000);f.finish(undefined,{ownWishStatuses:[{submissionId:newer.submissionId,state:'discarded',position:null,wishRevision:1}]});
 assert.equal(h.state(u,session).wishPositions.lastOutcome,'closed');assert.equal(h.runtime.nativeRelayState().entries.find(row=>row.clientId==='discarded').playedConfirmed,false);
});
test('Eigene absolute globale Plätze kommen nur von Firebase; fremde Texte und Besitzer bleiben privat',()=>{
 const f=setup(),h=f.h,a=h.user(3,'Erster'),b=h.user(4,'Zweiter'),as=h.open(a),bs=h.open(b);f.finish();submit(f,a,as,'one','Nur für Ersten');
 assert.equal(h.state(a,as).wishPositions.nextPosition,9);assert.equal(h.state(b,bs).wishPositions.total,0);assert.doesNotMatch(JSON.stringify(h.state(b,bs)),/Nur für Ersten|senderKey|ownerKey/);
 h.advance(10000);const post=f.posts.at(-1),query=post.body.ownWishQueries[0];f.finish(post,{ownWishStatuses:[{submissionId:query.submissionId,state:'preparing',position:3,wishRevision:2}]});
 assert.equal(h.state(a,as).wishPositions.nextPosition,3);assert.equal(h.state(a,as).wishPositions.nextItem.stage,'preparing');
});
