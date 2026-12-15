const replyTokens = 256;

export function coherentMobileLimits({userAgent = '', platform = '', maxTouchPoints = 0}) {
 const android = /Android/.test(userAgent);
 const appleMobile = /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
 if (!android && !appleMobile) return null;

 // Same context and framing room as the installed Coherent mobile PWA.
 const contextWindow = android ? 768 : 1024;
 return {contextWindow, inputTokens: contextWindow - 320, replyTokens};
}

export async function fitCoherentContext({buildMessages, history, evidence, limit, count}) {
 let messages = buildMessages(history, evidence);
 if (!limit) return {messages, evidenceCount: evidence.length};

 while (await count(messages) > limit) {
  if (history.length) history = history.slice(2);
  else if (evidence.length) evidence = evidence.slice(0, -1);
  else throw Error('coherent_context_limit');
  messages = buildMessages(history, evidence);
 }
 return {messages, evidenceCount: evidence.length};
}
