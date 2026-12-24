// Local stand-ins for the services the daemon talks to. Control on 127.0.0.1:8099.
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
const V = new URL('.', import.meta.url).pathname,
  log = (k, o) =>
    fs.appendFileSync(
      V + 'log/mock.log',
      JSON.stringify({ t: new Date().toISOString(), k, ...o }) + '\n'
    );
const S = {
  mode: 'ok',
  updates: [],
  uid: +process.env.U0 || 1,
  mid: +process.env.U0 || 1000,
  down: [],
  trello: { A: [], B: [] },
  chatwork: { 11: [], 12: [] },
  hang: false,
};
const waiters = [];
const now = () => Math.floor(Date.now() / 1000);
const body = (r) =>
  new Promise((d) => {
    const c = [];
    r.on('data', (x) => c.push(x));
    r.on('end', () => d(Buffer.concat(c).toString()));
  });
const send = (res, code, o, h = {}) => {
  res.writeHead(code, { 'content-type': 'application/json', ...h });
  res.end(typeof o === 'string' ? o : JSON.stringify(o));
};
const textOf = (c) =>
  typeof c === 'string'
    ? c
    : (c || [])
        .map((b) =>
          b.type === 'text'
            ? b.text
            : b.type === 'tool_result'
              ? '[TR]' + (typeof b.content === 'string' ? b.content : textOf(b.content))
              : ''
        )
        .join('\n');
function sse(res, model, blocks, stop) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'request-id': 'req_x',
    'anthropic-ratelimit-unified-status': 'allowed',
    'anthropic-ratelimit-unified-reset': String(now() + 7200),
    'anthropic-ratelimit-unified-representative-claim': 'five_hour',
  });
  const e = (t, d) => res.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`);
  e('message_start', {
    message: {
      id: 'msg_' + Math.random().toString(36).slice(2),
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    },
  });
  blocks.forEach((b, i) => {
    if (b.type === 'text') {
      e('content_block_start', { index: i, content_block: { type: 'text', text: '' } });
      e('content_block_delta', { index: i, delta: { type: 'text_delta', text: b.text } });
    } else {
      e('content_block_start', {
        index: i,
        content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} },
      });
      e('content_block_delta', {
        index: i,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) },
      });
    }
    e('content_block_stop', { index: i });
  });
  e('message_delta', {
    delta: { stop_reason: stop, stop_sequence: null },
    usage: { output_tokens: 9 },
  });
  e('message_stop', {});
  res.end();
}
async function anthropic(q, res, u) {
  const raw = await body(q);
  if (!u.pathname.startsWith('/v1/messages') || u.pathname.includes('count_tokens')) {
    log('claude-other', { p: u.pathname, m: q.method });
    return send(res, 404, { type: 'error', error: { type: 'not_found_error', message: 'x' } });
  }
  const b = JSON.parse(raw);
  const last = b.messages.at(-1);
  const lt = textOf(last.content);
  const mama = (b.tools || []).find((t) => /code_act/.test(t.name));
  const main = !!mama;
  fs.writeFileSync(V + 'log/last-' + (main ? 'main' : 'side') + '.json', raw);
  log('claude', {
    mode: S.mode,
    main,
    tools: (b.tools || []).map((t) => t.name),
    desc: mama?.description?.length,
    last: lt.slice(-300),
    n: b.messages.length,
  });
  if (S.mode === '401')
    return send(res, 401, {
      type: 'error',
      error: { type: 'authentication_error', message: 'Invalid authentication credentials' },
    });
  if (S.mode === '429' || (S.mode === '429after' && lt.includes('[TR]')))
    return send(
      res,
      429,
      {
        type: 'error',
        error: {
          type: 'rate_limit_error',
          message: "This request would exceed your account's rate limit.",
        },
      },
      {
        'anthropic-ratelimit-unified-status': 'rejected',
        'anthropic-ratelimit-unified-reset': String(S.reset || now() + 3600),
        'anthropic-ratelimit-unified-representative-claim': 'five_hour',
        'anthropic-ratelimit-unified-5h-status': 'rejected',
        'anthropic-ratelimit-unified-5h-reset': String(S.reset || now() + 3600),
        'anthropic-ratelimit-unified-5h-utilization': '1',
        'retry-after': '3600',
        'x-should-retry': 'false',
      }
    );
  // An instruction in a chat message: DO<<<javascript>>> runs it through code_act; else a plain reply.
  const user =
    b.messages
      .filter((m) => m.role === 'user')
      .map((m) => textOf(m.content))
      .filter((t) => !t.startsWith('[TR]'))
      .at(-1) || '';
  const code = [...user.matchAll(/DO<<<([\s\S]*?)>>>/g)].at(-1);
  if (main && code && !lt.includes('[TR]')) {
    const input = { code: code[1] };
    return sse(
      res,
      b.model,
      [
        {
          type: 'tool_use',
          id: 'toolu_' + Math.random().toString(36).slice(2),
          name: mama.name,
          input,
        },
      ],
      'tool_use'
    );
  }
  const tr = lt.includes('[TR]') ? lt.slice(lt.indexOf('[TR]') + 4) : null;
  if (tr) log('tool-result', { r: tr.slice(0, 6000) });
  sse(
    res,
    b.model,
    [
      {
        type: 'text',
        text: tr
          ? 'RESULT ' + tr.replace(/\s+/g, ' ').slice(0, 3000)
          : /reply with the single word ok/i.test(lt)
            ? 'OK'
            : 'REPLY to: ' + lt.trim().split('\n').at(-1).slice(0, 120),
      },
    ],
    'end_turn'
  );
}
async function telegram(q, res, u) {
  const m = u.pathname.split('/').at(-1);
  const raw = await body(q);
  let p = {};
  try {
    p = JSON.parse(raw);
  } catch {}
  for (const [k, v] of u.searchParams) p[k] = v;
  if (m === 'getUpdates') {
    if (+p.offset > 0) S.updates = S.updates.filter((x) => x.update_id >= +p.offset);
    const give = () => S.updates.filter((x) => x.update_id >= (+p.offset || 0));
    let r = give();
    if (!r.length)
      await new Promise((d) => {
        const t = setTimeout(d, Math.min((+p.timeout || 0) * 1000, 20000));
        waiters.push(() => {
          clearTimeout(t);
          d();
        });
      });
    r = give();
    return send(res, 200, { ok: true, result: r });
  }
  if (m === 'getMe')
    return send(res, 200, {
      ok: true,
      result: {
        id: 999,
        is_bot: true,
        first_name: 'Stand-in',
        username: 'standin_bot',
        can_join_groups: true,
        can_read_all_group_messages: true,
      },
    });
  if (m === 'getChat')
    return send(res, 200, {
      ok: true,
      result: { id: +p.chat_id, type: +p.chat_id < 0 ? 'supergroup' : 'private', title: 'Fixture' },
    });
  if (/^(send|edit|delete)/.test(m) && m !== 'sendChatAction') {
    log('telegram', { m, chat: p.chat_id, text: p.text, mid: p.message_id, kb: p.reply_markup });
    if (m.startsWith('delete')) return send(res, 200, { ok: true, result: true });
    return send(res, 200, {
      ok: true,
      result: {
        message_id: p.message_id ? +p.message_id : ++S.mid,
        date: now(),
        chat: { id: +p.chat_id, type: +p.chat_id < 0 ? 'supergroup' : 'private' },
        text: p.text,
      },
    });
  }
  send(res, 200, { ok: true, result: true });
}
const srv = https.createServer(
  { key: fs.readFileSync(V + 'ca/s.key'), cert: fs.readFileSync(V + 'ca/s.crt') },
  async (q, res) => {
    const h = q.headers.host,
      u = new URL(q.url, 'https://' + h);
    try {
      if (h.includes('telegram')) return await telegram(q, res, u);
      if (h.includes('anthropic') || h.includes('claude')) return await anthropic(q, res, u);
      if (h.includes('trello')) {
        const b = u.pathname.match(/boards\/([^/]+)\/actions/)?.[1];
        log('trello', { p: u.pathname, since: u.searchParams.get('since') });
        if (b) {
          const v = S.trello[b];
          if (v === 'fail') return send(res, 500, 'broken');
          if (v === 'hang') return;
          return send(
            res,
            200,
            (v || [])
              .filter((a) => a.date >= u.searchParams.get('since'))
              .slice()
              .reverse()
          );
        }
        return send(res, 200, []);
      }
      if (h.includes('chatwork')) {
        const r = u.pathname.match(/rooms\/(\d+)\/messages/)?.[1];
        log('chatwork', { p: u.pathname });
        if (u.pathname.endsWith('/me')) return send(res, 200, { account_id: 1, name: 'x' });
        if (r) {
          if (S.cwDelay) await new Promise((d) => setTimeout(d, S.cwDelay));
          return S.chatwork[r].length
            ? send(res, 200, S.chatwork[r])
            : (res.writeHead(204), res.end());
        }
        return send(res, 200, []);
      }
      send(res, 404, {});
    } catch (e) {
      log('err', { e: String(e) });
      try {
        send(res, 500, {});
      } catch {}
    }
  }
);
srv.listen(443, '127.0.0.1');
http
  .createServer(async (q, res) => {
    const o = JSON.parse((await body(q)) || '{}');
    if (o.set) Object.assign(S, o.set);
    if (o.raw) {
      S.updates.push({
        update_id: S.uid++,
        message: { message_id: ++S.mid, date: now(), ...o.raw },
      });
      waiters.splice(0).forEach((f) => f());
    }
    if (o.say) {
      const { chat, from, text, name } = o.say;
      const mid = ++S.mid;
      S.updates.push({
        update_id: S.uid++,
        message: {
          message_id: mid,
          date: now(),
          chat: { id: chat, type: chat < 0 ? 'supergroup' : 'private', title: 'Fixture' },
          from: { id: from, is_bot: false, first_name: name || 'P' + from },
          text,
          ...(text.startsWith('/')
            ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] }
            : {}),
        },
      });
      log('user', { chat, from, text });
      waiters.splice(0).forEach((f) => f());
    }
    send(res, 200, { ...S, updates: S.updates.length });
  })
  .listen(8099, '127.0.0.1');
process.on('uncaughtException', (e) => log('crash', { e: String(e.stack) }));
