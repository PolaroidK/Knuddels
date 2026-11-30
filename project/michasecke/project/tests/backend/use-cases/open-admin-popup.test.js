'use strict';
const assert=require('assert'),load=require('../support/load-app-module');
const App={_prepareAdminPopup:user=>user==='Admin'?{user,view:'admin',pageData:{presentation:'popup'}}:null};
load('server/use-cases/open-admin-popup.js',App);
assert.strictEqual(App._openAdminPopup('Guest'),null);
assert.deepStrictEqual(JSON.parse(JSON.stringify(App._openAdminPopup('Admin'))),{popup:{user:'Admin',view:'admin',pageData:{presentation:'popup'}}});
