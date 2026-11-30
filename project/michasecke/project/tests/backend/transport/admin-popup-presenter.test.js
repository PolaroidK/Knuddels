'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
let shown;
function HTMLFile(path,data){this.path=path;this.data=data}
const App={adminPopupConfiguration:{assetPath:'index.html',width:840,height:620}};
const AppContent={popupContent:(file,width,height)=>({file,width,height,setResponsive:()=>{}})};
load('server/transport/admin-popup-presenter.js',App,{AppContent,HTMLFile,AppViewMode:{Popup:'Popup',Headerbar:'Headerbar'}});
const user={canShowAppViewMode:()=>true,canSendAppContent:()=>true,sendAppContent:content=>{shown=content;return {getAppContent:()=>content}}};
assert.strictEqual(App._showAdminPopup(user,{popup:{pageData:{initialView:'admin'}}}),true);
assert.strictEqual(shown.width,840);
