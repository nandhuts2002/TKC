# TKC Plantations Website — Product Requirements Document

**Document status:** Draft 1.0  
**Prepared for:** TKC Plantations  
**Repository:** `nandhuts2002/TKC`  
**Current implementation:** Nuxt 3 single-page marketing and product-discovery website

## 1. Executive Summary

TKC Plantations needs a premium digital storefront that communicates the estate's history, location, crops, processing standards and product range, and converts interested visitors into qualified leads or buyers.

The current product establishes a strong visual and editorial foundation: a cinematic hero, scroll-led family history, crop storytelling, detailed cardamom processing, machinery gallery, location visualization and featured products. The next phase must turn this experience from a brochure and prototype into a credible, measurable commerce-ready website.

## 2. Product Context

TKC Plantations is a family estate in Vandiperiyar, Idukki, Kerala, at approximately 3,400 feet near the Periyar Tiger Reserve. The estate traces its origin to 1942 and is managed in subsequent generations by the Kurian/Thomas family. Cardamom is the primary crop, with black pepper and coffee as important complementary products.

The website should position TKC as:

- A generational, family-owned plantation
- A source of premium Idukki cardamom, pepper and coffee
- Nature-conscious and rooted in traditional cultivation
- A vertically integrated producer with washing, drying, polishing, grading and selective Sortex processing
- Suitable for both retail customers and higher-value/export trade inquiries

## 3. Product Goals

1. Explain the estate's heritage and trust in under two minutes.
2. Present cardamom, pepper and coffee clearly and accurately.
3. Demonstrate quality control through transparent processing and equipment stories.
4. Enable visitors to discover and purchase estate products.
5. Capture serious wholesale, export and general inquiries.
6. Support mobile, low-bandwidth and reduced-motion usage.
7. Establish the technical foundation for SEO and future commerce.

## 4. Target Users

### Retail customers

**Needs:** Origin confidence, product quality, price, availability and a simple purchase path.  
**Primary actions:** View products, understand origin, add items to cart, complete checkout.

### Chefs and specialty retailers

**Needs:** Grade, consistency, aroma, packaging and reliability.  
**Primary actions:** Understand processing, request bulk/export details and contact the estate.

### Exporters and institutional buyers

**Needs:** Capacity, grade allocation, sorting process, traceability and contact reliability.  
**Primary actions:** Review processing details and submit a trade inquiry.

### Returning visitors and community members

**Needs:** Harvest updates, plantation stories and family information.  
**Primary actions:** Read updates and subscribe to estate news.

## 5. Current Product Experience

The implemented experience is organized as one continuous page:

1. Animated opening logo and hero
2. Estate highlights
3. Generational story
4. Crops overview
5. Cardamom pod animation
6. Processing workflow and machinery
7. Filterable image gallery and lightbox
8. Location and elevation illustration
9. Farming philosophy
10. Featured products and in-memory cart
11. Commitment statement
12. Footer links and email subscription prototype

The implementation uses Nuxt 3, Vue 3, GSAP, ScrollTrigger and Lenis, with static generation and base-URL-aware assets for GitHub Pages deployment.

## 6. Functional Requirements

### P0 — required for launch

#### FR-1: Product catalog

- Display name, origin, size/weight, price and imagery for each product.
- Support stock and availability state.
- Include product detail content such as flavor profile, usage and processing/harvest context.
- Prevent purchase actions for unavailable products.

#### FR-2: Shopping cart

- Persist cart items across navigation and page reloads.
- Support quantity changes and item removal.
- Calculate subtotals, delivery or tax values, and total accurately.
- Replace the current in-memory counter with a persistent cart experience.

#### FR-3: Checkout

- Provide a secure checkout for supported delivery regions.
- Collect validated customer, delivery and payment information.
- Display fulfillment status and order confirmation.
- Send a customer confirmation and an estate order notification.

#### FR-4: Inquiry and trade lead capture

- Add a contact/inquiry form for retail support, wholesale and export inquiries.
- Collect name, email or phone, inquiry type, message and optional quantity/destination.
- Validate input and show success/failure feedback.
- Notify the estate and store submissions durably.

#### FR-5: Newsletter subscription

- Validate and submit email addresses to a real subscriber system.
- Prevent duplicate submissions and expose provider or network failures.
- Include consent disclosure and unsubscribe support.
- Replace the current client-only success state.

#### FR-6: Navigation and search

- Keep desktop and mobile navigation accessible and keyboard-operable.
- Implement search or remove non-functional search UI.
- Implement account behavior or remove the account control until available.
- Replace placeholder account, track-order and shop navigation targets with real destinations.

#### FR-7: Estate and processing accuracy

- Confirm family names and relationship details displayed in the story.
- Replace missing portrait and estate photography placeholders.
- Label illustrative or approximate location content clearly.
- Add a source for or remove unsupported operational claims.

#### FR-8: Gallery

- Preserve category filters and keyboard lightbox controls.
- Add image descriptions and loading/error handling.
- Ensure the modal traps focus and restores focus on close.

### P1 — required for a strong growth phase

- Harvest and journal/news content
- Product search and filtering
- Customer account and order history
- Shipping rules and checkout zones
- WhatsApp or direct phone contact
- Language support if relevant (English/Malayalam)
- Admin interface for products, stock, orders and content
- Analytics and conversion funnel events

### P2 — future opportunities

- Lot-level cardamom traceability
- Export buyer self-service
- Subscriptions or seasonal harvest bundles
- Wishlist and recently viewed products
- Regional fulfillment and tax optimization
- Content personalization

## 7. Experience Requirements

### Information architecture

```text
Home
├── About Us
├── Our Story
├── Our Crops
│   ├── Cardamom
│   ├── Black Pepper
│   └── Coffee
├── Processing
├── Gallery
├── Farming Philosophy
├── Shop
└── Contact
```

The single-page structure is appropriate for brand discovery. Product detail, checkout, order confirmation and account flows should use dedicated routes once commerce is introduced.

### Primary conversion paths

1. `Hero → Shop → Product → Cart → Checkout`
2. `Processing → Trade inquiry form`
3. `Story/Location → Contact`
4. `Footer subscription → Confirmed signup`

## 8. Content Requirements

Required content owners:

- Estate name and legal entity
- Family history and verified founder names
- Physical address and contact channels
- Product descriptions, prices and pack sizes
- Grade definitions and processing claims
- Shipping, returns and refund policy
- Privacy policy and terms
- Consent and cookie copy

The PRD does not approve unverified historical or operational claims. The existing story code explicitly contains a name-confirmation note; this must be resolved before launch.

## 9. Non-Functional Requirements

### Performance

- Initial page load should achieve a good Core Web Vitals score on mobile.
- The hero and opening loader must not delay the primary content unnecessarily.
- Use responsive image variants and modern formats.
- Lazy-load below-the-fold imagery.
- Minimize and monitor third-party scripts.

### Accessibility

- Target WCAG 2.1 AA.
- Preserve semantic headings and readable text contrast.
- Provide keyboard-accessible navigation, gallery and controls.
- Respect `prefers-reduced-motion`.
- Use visible focus indicators and descriptive labels.
- Do not rely on color alone to communicate state.

### Reliability

- Core static content must remain available during backend outages.
- Commerce forms must surface retryable, user-readable errors.
- Payment and order state must be server-validated.
- Avoid duplicate orders or subscriptions.

### SEO and sharing

- Add unique route titles and descriptions where routes are added.
- Add Open Graph and Twitter sharing metadata.
- Add structured data for organization and products.
- Generate canonical URLs and a sitemap.
- Add robots configuration and analytics privacy controls.

### Security and privacy

- Secure all form submission endpoints.
- Add rate limiting and spam protection.
- Store only necessary customer data.
- Never expose payment secrets in client code.
- Use HTTPS and secure cookies for authenticated sessions.
- Define retention and deletion processes.

## 10. Analytics and Success Metrics

### North-star metrics

- Completed orders
- Qualified wholesale/export inquiries
- Newsletter subscribers who convert

### Launch metrics

- 95% of sessions can reach core content without runtime errors
- Mobile and desktop conversion event coverage
- Search-to-product and product-to-cart conversion
- Cart-to-checkout and checkout completion rate
- Average lead quality and response time
- Gallery, processing and story engagement
- Core Web Vitals in the target range

## 11. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Historical or crop claims are inaccurate | Trust and legal risk | Obtain written client approval for all copy |
| Prototype commerce actions create false purchase expectations | Customer frustration | Clearly label demo state or implement checkout before marketing traffic |
| Heavy animation harms mobile performance | Lower SEO and conversion | Progressive enhancement, reduced-motion support and image optimization |
| Placeholder controls imply unsupported features | Broken user trust | Remove or implement search, account and order tracking |
| Cardamom claims conflict with regulatory or buyer standards | Commercial risk | Use verifiable grades and processes with source documentation |
| Static hosting limits backend features | Blocks leads, payments and order management | Introduce serverless functions or a managed commerce backend |

## 12. Dependencies

- Verified estate copy and brand assets
- Product catalogue and commercial terms
- Packaging and fulfillment dimensions
- Payment, shipping and tax configuration
- Domain and hosting configuration
- Email and newsletter provider
- CMS or controlled content update workflow
- Consent, privacy and return policies

## 13. Delivery Roadmap

### Phase 1 — Content and launch readiness

- Verify copy and replace placeholders
- Remove or implement non-functional controls
- Implement contact and newsletter backends
- Add SEO metadata, sitemap and structured data
- Add accessibility and responsive QA
- Establish basic analytics

### Phase 2 — Commerce MVP

- Product detail pages
- Persistent cart
- Secure checkout and payments
- Stock and order confirmation
- Shipping zones and tax rules
- Admin order workflow

### Phase 3 — Growth

- CMS or admin content tools
- Customer accounts
- Harvest journal
- Trade/export lead workflow
- Search, filters and merchandising
- Campaign and newsletter measurement

## 14. Acceptance Criteria

The launch-ready baseline should satisfy:

1. Every visible action produces a real, relevant result.
2. No product or subscription control claims an action that the backend does not perform.
3. The family history has approved names and years.
4. A visitor can identify the estate, crops, location and product range on the first viewport and within the navigation.
5. Mobile navigation, gallery controls and forms are keyboard-accessible.
6. Reduced-motion users receive usable content without scroll-pin or animation dependencies.
7. Static production generation succeeds with the configured base URL.
8. Core pages and images pass broken-link and broken-image checks.
9. Contact, newsletter and commerce submissions have server-side validation and success/error states.
10. Required legal, privacy, shipping and return information is published.
