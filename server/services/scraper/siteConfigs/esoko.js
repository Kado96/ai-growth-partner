/**
 * Configuration de scraping pour ESOKO Burundi (Akazi)
 */
module.exports = {
  name: 'ESOKO Akazi',
  baseUrl: 'https://www.esoko.bi',
  categories: [
    { label: "Offre d'emploi", url: 'https://www.esoko.bi/akazi/category/offre-d-emploi/' },
    { label: "Appel d'offre", url: 'https://www.esoko.bi/akazi/category/appel-d-offre/' },
    { label: "Stage", url: 'https://www.esoko.bi/akazi/category/stage/' },
    { label: "Consultance", url: 'https://www.esoko.bi/akazi/category/consultance/' },
    { label: "Bourse", url: 'https://www.esoko.bi/akazi/category/bourse/' },
    { label: "Formation", url: 'https://www.esoko.bi/akazi/category/formation/' },
    { label: "Communiqué", url: 'https://www.esoko.bi/akazi/category/communique/' }
  ],
  pagination: {
    type: 'query',
    param: 'page'
  },
  selectors: {
    exclude: '.carousel, .carousel-inner, .slider, nav, footer, script, style'
  },
  isOfferUrl: (href, cat) => {
    return /\/akazi\/(job|tender|internship|consultancy|scholarship|training|communique)\/[^/?#]+/i.test(href);
  },
  extractDetail: ($, url, cat) => {
    const title = $('#vacancy_business_introduction h1, .job-title, h1').first().text().trim() ||
                  $('title').text().replace(/\s*[-|].*$/, '').trim();

    const organization = $('#vacancy_business_introduction .company, .company-name, [class*="company"]').first().text().trim() ||
                         $('#vacancy_business_introduction p').first().text().trim();

    const deadline = $('[class*="deadline"], [class*="date"], time').filter((_, el) => {
      return $(el).text().includes('202');
    }).first().text().trim();

    const descEl = $('#vacancy_translated_description, #AllContent, .job-description, .vacancy-description, .blog-post-area article');
    const rawHtml = descEl.length > 0 ? descEl.html() : $('main, article, .content').first().html() || '';

    const { stripHtml } = require('../aiOfferStructurerService');
    const rawText = stripHtml(rawHtml);

    return {
      title,
      organization,
      deadline,
      publishedAt: new Date().toISOString(),
      rawText
    };
  }
};
