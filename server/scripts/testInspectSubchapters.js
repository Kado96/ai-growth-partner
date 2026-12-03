const axios = require('axios');
const cheerio = require('cheerio');

async function testInspect() {
  const url = 'https://www.esoko.bi/akazi/job/officer-disaster-preparedness-response/';
  const res = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  });
  const $ = cheerio.load(res.data);
  const container = $('.blog-post-area');
  console.log('Trouve container .blog-post-area ?', container.length > 0);

  // Analyser les sous-sections
  container.find('h2, h3, h4, h5, b, strong').each((i, el) => {
    const txt = $(el).text().trim();
    if (txt.length > 3 && txt.length < 80) {
      console.log('Sous-chapitre:', txt);
    }
  });
}

testInspect().catch(e => console.error(e.message));
