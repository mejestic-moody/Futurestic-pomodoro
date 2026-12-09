var http = require('http');
var fs = require('fs');
var path = require('path');
var url = require('url');
var childProcess = require('child_process');

var ROOT = __dirname;
var HOST = process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1');
var PORT = parseInt(process.env.PORT, 10) || 5500;
var portAttempts = 0;

var MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8'
};

function openBrowser(address) {
  var cmd;
  if (process.platform === 'win32') {
    cmd = 'start "" "' + address + '"';
  } else if (process.platform === 'darwin') {
    cmd = 'open "' + address + '"';
  } else {
    cmd = 'xdg-open "' + address + '"';
  }
  try {
    childProcess.exec(cmd, function () {});
  } catch (e) {
    console.warn('Could not open browser automatically:', e.message);
  }
}

var server = http.createServer(function (req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Method Not Allowed');
    return;
  }

  var parsed = url.parse(req.url);
  var pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname || '/');
  } catch (e) {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';

  var rootResolved = path.resolve(ROOT);
  var filePath = path.resolve(path.join(rootResolved, pathname));
  if (filePath !== rootResolved && filePath.indexOf(rootResolved + path.sep) !== 0) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, function (err, stat) {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    var type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    var headers = {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };

    if (req.method === 'HEAD') {
      res.writeHead(200, headers);
      res.end();
      return;
    }

    var stream = fs.createReadStream(filePath);
    stream.on('error', function () {
      res.writeHead(500);
      res.end('Internal Server Error');
    });
    res.writeHead(200, headers);
    stream.pipe(res);
  });
});

server.on('error', function (err) {
  if (err.code === 'EADDRINUSE' && portAttempts < 5) {
    portAttempts += 1;
    PORT += 1;
    console.log('Port busy, trying ' + PORT + '...');
    server.listen(PORT, HOST);
  } else {
    console.error('Server error: ' + err.message);
    process.exit(1);
  }
});

server.listen(PORT, HOST, function () {
  var address = 'http://localhost:' + PORT + '/';
  console.log('');
  console.log('  FocusFlow is running at ' + address);
  console.log('  Press Ctrl+C to stop the server.');
  console.log('');
  if (process.argv.indexOf('--no-open') === -1) {
    openBrowser(address);
  }
});
