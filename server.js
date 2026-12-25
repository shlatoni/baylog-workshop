const http = require('node:http');
const fs = require('node:fs');
const store = require('./store')(__dirname + '/workshop.db');
const host = '127.0.0.1:3040';
const page = fs.readFileSync(__dirname + '/index.html');

function error(res, status, message) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify({error:message}));
}
http.createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  if (req.headers.host !== host) return error(res,403,'Forbidden request');
  if (req.url === '/' && req.method === 'GET')
    return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page);
  if (req.url !== '/jobs') return error(res,404,'Not found');
  res.setHeader('Content-Type','application/json');
  try {
    if (req.method === 'POST') {
      if (req.headers.origin !== 'http://' + host || req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
        return error(res,403,'Forbidden request');
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) return error(res,413,'Request is too large');
      }
      let data;
      try { data = JSON.parse(body); }
      catch { return error(res,400,'Invalid JSON'); }
      store.change(data);
    } else if (req.method !== 'GET') return error(res,405,'Method not allowed');
    res.end(JSON.stringify(store.list()));
  } catch (e) {
    error(res,400,e.code ? 'Unable to save job' : e.message);
  }
}).listen(3040,'127.0.0.1',()=>console.log('http://' + host));
