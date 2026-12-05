// DEVELOPMENT ONLY. LocalDB listens on a Windows named pipe, but the mssql/tedious driver
// speaks TDS over TCP. This relay forwards 127.0.0.1:<port> to the LocalDB pipe so the API
// can be tested locally exactly as it runs against Azure. Never used in production.
// LocalDB stops itself when idle and gets a new pipe name when it starts again, so the pipe is
// looked up (and the instance started) for every new connection.
import net from 'node:net';
import { execSync } from 'node:child_process';

const instance = process.env.LOCALDB_INSTANCE || 'MSSQLLocalDB';
const port = Number(process.env.RELAY_PORT || 14330);

function currentPipe() {
  let info = execSync(`sqllocaldb info ${instance}`).toString();
  if (!/State:\s*Running/i.test(info)) {
    execSync(`sqllocaldb start ${instance}`, { stdio: 'ignore' });
    info = execSync(`sqllocaldb info ${instance}`).toString();
  }
  const pipe = /pipe name:\s*(\S+)/i.exec(info)?.[1];
  if (!pipe) throw new Error('Could not find the LocalDB pipe name');
  return pipe.replace(/^np:/, '');
}

net.createServer((client) => {
  let pipePath;
  try { pipePath = currentPipe(); } catch (e) { console.error('[relay]', e.message); client.destroy(); return; }
  const server = net.connect(pipePath);
  client.pipe(server).pipe(client);
  const close = () => { client.destroy(); server.destroy(); };
  client.on('error', close); server.on('error', close);
}).listen(port, '127.0.0.1', () => console.log(`[relay] 127.0.0.1:${port} -> LocalDB ${instance}`));
