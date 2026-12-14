import {createServer} from 'node:http';
import {createServer as createViteServer} from 'vite';
const port=Number(process.env.LOGIN_UI_PORT);
const vite=await createViteServer({server:{middlewareMode:true,proxy:{}},appType:'custom'});
const html=`<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>로그인 디자인 로컬 검수</title></head><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {SacredLogin} from '/src/sacred-login.tsx';
import '/src/styles.css';import '/src/themes.css';
function Preview(){const[busy,setBusy]=React.useState(false);return React.createElement(SacredLogin,{error:'',busy,local:false,identities:[],onLocalLogin:async()=>{},onOtherLogin:async()=>{setBusy(true);await fetch('/__switch',{method:'POST'});setBusy(false);}});}
createRoot(document.getElementById('root')).render(React.createElement(Preview));
</script></body></html>`;
let switches=0,logins=0;
const server=createServer(async(req,res)=>{if(req.url==='/__shutdown'){res.end();await vite.close();server.closeAllConnections();server.close(()=>process.exit());return;}if(req.url==='/__switch'){switches++;res.end();return;}if(req.url==='/__counts'){res.setHeader('content-type','application/json');res.end(JSON.stringify({switches,logins}));return;}if(req.url==='/api/auth/login'){logins++;res.setHeader('content-type','text/html');res.end('<h1>Isolated login endpoint reached</h1>');return;}if(req.url==='/'||req.url?.startsWith('/?')){res.setHeader('content-type','text/html');res.end(await vite.transformIndexHtml('/',html));return;}vite.middlewares(req,res,()=>{res.statusCode=404;res.end();});});
server.listen(port,'127.0.0.1',()=>console.log('LOGIN_UI_READY'));
