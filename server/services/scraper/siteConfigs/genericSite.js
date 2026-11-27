/**
 * Configuration générique pour portails d'opportunités au Burundi & Région
 * Exemple : Portail d'emploi standard (compatible WordPress / CMS d'offres)
 */
module.exports = {
  name: 'Burundi Emploi Générique',
  baseUrl: 'https://opportunites-burundi.com',
  categories: [
    { label: "Offre d'emploi", url: 'https://opportunites-burundi.com/offres' },
    { label: "Stage", url: 'https://opportunites-burundi.com/stages' }
  ],
  pagination: {
    type: 'query',
    param: 'paged'
  },
  selectors: {
    offerLink: 'article h2 a, .job-listing a, .post-title a',
    exclude: '.sidebar, .header, .footer, .related-posts, nav'
  },
  isOfferUrl: (href) => {
    return /\/(offre|job|stage|opportunite|tender)\/[^/?#]+/i.test(href);
  }
};
