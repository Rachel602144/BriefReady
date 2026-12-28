import { createServer } from 'node:http';

/**
 * A stand-in for Google's server, used only by the browser tests. It is never part of the site.
 * It behaves like a careless AI on purpose: it invents a feature and a date, and calls "modern" clear.
 * Words inside the message choose how it fails, so tests can run side by side.
 */
const point = (topic: string, label: string, quote: string, isVague = false, isExclusion = false) => ({ topic, label, quote, isVague, isExclusion, reason: isVague ? 'It can mean different things.' : '' });

createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => { body += chunk; });
  request.on('end', () => {
    const message = body ? (JSON.parse(body) as { contents: { parts: { text: string }[] }[] }).contents[0]!.parts[0]!.text : '';
    const send = (status: number, text: string) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(text); };
    if (message.includes('[busy]')) return send(429, '{}');
    const reply = message.includes('[broken]') ? '{"projectType": "web' : JSON.stringify({
      projectType: message.includes('app for') ? 'mobile_app' : 'website',
      points: message.includes('bakery') ? [
        point('project_type', 'Website', 'modern website for my bakery'), point('scope_size', 'Page count', '5 pages'), point('look', 'Modern look', 'modern'),
        point('feature', 'Home delivery', 'home delivery across the city'), point('launch_date', 'Launch in 7 days', 'in 7 days'),
      ] : [],
      questions: message.includes('bakery') ? [{ topic: 'main_job', question: 'What should people be able to do on the bakery website?', whyItMatters: 'Taking orders is a bigger job than showing a menu.', choices: ['See the menu', 'Order cakes online', 'Book a custom cake'] }] : [],
      conflicts: [],
    });
    return send(200, JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] }, finishReason: 'STOP' }] }));
  });
}).listen(4010);
