const axios = require('axios');
const cheerio = require('cheerio');

async function inspectFullStructure() {
  const url = 'https://www.esoko.bi/akazi/job/officer-disaster-preparedness-response/';
  const res = await axios.get(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
  });
  const $ = cheerio.load(res.data);
  const post = $('.blog-post-area');
  
  // Inspecter les enfants directs de blog-post-area
  console.log('--- ENFANTS DE .blog-post-area ---');
  post.children().each((i, el) => {
    const tag = el.tagName;
    const id = $(el).attr('id') || '';
    const cls = $(el).attr('class') || '';
    const textPreview = $(el).text().replace(/\s+/g, ' ').trim().slice(0, 70);
    console.log(`[${i}] <${tag} id="${id}" class="${cls}"> -> "${textPreview}"`);
  });
}

inspectFullStructure().catch(console.error);
