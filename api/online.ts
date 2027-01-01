/** The relay for tables with friends, as Vercel runs it (see vercel.json). */
import { createServer } from 'node:http';
import { attachRelay } from '../src/online/relay.ts';

const server = createServer((request, response) => relay.answer(request, response, () => response.writeHead(404).end()));
const relay = attachRelay(server);

export default server;
