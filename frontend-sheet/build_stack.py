# path: build_stack.py
"""Build the 100-pattern stack page from researched public catalog entries.

21st entries below are from the public-community research pass (titles, authors,
URLs, pattern notes). ThreeUI entries are filled from the ThreeUI research pass.
Prompts are original SarkariJobs+ implementation briefs, not copied locked text.
"""
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent

TWENTYFIRST = [
    ("Bento","KinfeMichael Tariku","bento","https://21st.dev/@kinfe123/components/bento","Asymmetric tile grid, mixed spans, icon-plus-copy cards, soft surface, staggered reveal"),
    ("Bento Grid","Manu Arora","bento","https://21st.dev/@manuarora700/components/bento-grid","Varied-span grid, visual header in cards, light surface, hover lift"),
    ("Ruixen Bento Cards","Ruixen","bento","https://21st.dev/@ruixen.ui/components/ruixen-bento-cards","Clean multi-size cards with embedded mini-visuals and subtle borders"),
    ("Stats Bento","ui layout","bento","https://21st.dev/@uilayout.contact/components/stats-bento","Number-led tiles, large numerals, small labels, compact dashboard grid"),
    ("Animated Features Bento with Live Diagrams","Kedhareswer Naidu","bento","https://21st.dev/@kedhareswer/components/ink-orbit-features","Bento tiles with live diagrams, orbit motif, animated data visuals"),
    ("Agency Hero Section","ShadcnSpace","hero","https://21st.dev/@shadcnspace/components/hero-01","Bold headline, dual CTA, social-proof row, product visual below the fold"),
    ("HeroSectionWithGradient","Ruixen","hero","https://21st.dev/@ruixen.ui/components/hero-section-with-gradient","Centered type over animated gradient wash, pill CTA, airy spacing"),
    ("Centered Hero with Image Fan","felipemenezes098","hero","https://21st.dev/@felipemenezes098/components/hero-10","Centered headline with fanned rotated image cards beneath"),
    ("Bento Grid Product Hero with Live Metric Cards","themeocean","hero","https://21st.dev/@themeocean/components/bento-grid-product-hero-with-live-metric-cards","Value-prop copy plus asymmetric bento of live metric and status cards"),
    ("Minimalist Hero Fashion","Kokonut UI","hero","https://21st.dev/@kokonutd/components/hero-fashion","Editorial restraint, oversized type, sparse imagery, monochrome palette"),
    ("Executive Pricing Plan","WRAPCODERS","pricing","https://21st.dev/@wrapcoders/components/executive-pricing-plan","Tiered cards, highlighted popular plan, checklists, dark premium surface"),
    ("Vitra — Glass Pricing Section","Code And Chill","pricing","https://21st.dev/@codeandchill/components/vitra-glass-pricing","Translucent glass cards over glow, blur backdrop, elevated featured tier"),
    ("Dark Bento Pricing","WRAPCODERS","pricing","https://21st.dev/@wrapcoders/components/dark-bento-pricing","Dark bento-composed pricing tiles, mixed spans, high-contrast numerals"),
    ("Minimal Pricing Plan","WRAPCODERS","pricing","https://21st.dev/@wrapcoders/components/minimal-pricing-plan","Few-card restraint, thin borders, small type, generous whitespace"),
    ("Pricing Section","Mikolaj Dobrucki","pricing","https://21st.dev/@mikolajdobrucki/components/pricing","Glass feature-list cards, highlighted middle tier, toggle pattern"),
    ("Testimonials Marquee","ShadcnSpace","testimonials","https://21st.dev/@shadcnspace/components/marquee-01","Infinite scrolling testimonial rows, avatar name role, edge fade masks"),
    ("Animated Testimonials","Manu Arora","testimonials","https://21st.dev/@manuarora700/components/animated-testimonials","Featured quote with animated transitions and large display quote type"),
    ("Circular Testimonials","Maxim Bortnikov","testimonials","https://21st.dev/@maxim.bort.devel/components/circular-testimonials","Circular avatar and quote carousel arrangement with rotating selection"),
    ("Minimal Testimonial","Jatin Yadav","testimonials","https://21st.dev/@jatin-yadav05/components/minimal-testimonial","Single centered quote, minimal chrome, small attribution, muted palette"),
    ("Elegant Dark Pattern","Jatin Yadav","background","https://21st.dev/@jatin-yadav05/components/elegant-dark-pattern","Dark tonal repeating pattern behind content, low contrast texture"),
    ("Dot Pattern","Dillion Verma","background","https://21st.dev/@dillionverma/components/dot-pattern","Dot matrix field with optional radial mask behind hero or cards"),
    ("Aurora","kevingirelli","background","https://21st.dev/@kevingirelli/components/aurora","Slow-moving aurora colour washes and blurred gradients on a dark base"),
    ("Tailwind CSS Background Snippet","Julien Thibeaut","background","https://21st.dev/@ibelick/components/tailwind-css-background-snippet","Lightweight gradient, grid, and radial decorative utility layers"),
    ("Mesh Gradient","Dmitry","background","https://21st.dev/@goosen-x/components/gooseui-mesh-gradient","Multi-stop mesh gradient blobs with soft saturation and no hard edges"),
    ("Fernly — Project Management Dashboard with Kanban","Code And Chill","dashboard","https://21st.dev/@codeandchill/components/fernly-project-dashboard","Sidebar plus kanban columns, dense cards, status pills"),
    ("Analytics Dashboard","Automate Flows w/ Troy","dashboard","https://21st.dev/@automateflows/components/liquid-glass-dashboard-v2","Liquid-glass panels and chart cards over a tinted background"),
    ("Dual Metric Card","noahgdev","dashboard","https://21st.dev/@noahgdev/components/dashboardcn-dual-metric-card","Two metrics side by side with share badges and segmented meters"),
    ("Liquid Glass Card","Ali Imam","dashboard","https://21st.dev/@designali-in/components/liquid-glass-card","Frosted translucent card with blur layers and subtle border highlight"),
    ("Uptime Card","Kokonut UI","dashboard","https://21st.dev/@kokonutd/components/uptime-card","N-day bar strip per service with hover-magnify bars and status colour"),
    ("Shimmer Button","Dillion Verma (Magic UI)","button/cta","https://21st.dev/@dillionverma/components/shimmer-button","Pill button with light travelling around the perimeter on dark surface"),
    ("Shiny Button","Magic UI","button/cta","https://21st.dev/@magicui/components/shiny-button","Glossy sheen sweep on a primary call-to-action button"),
    ("Magnetic Button","Bundui.io","button/cta","https://21st.dev/@bundui/components/magnetic-button","Cursor-attracted pill button with spring pull toward the pointer"),
    ("Call to Action","felipemenezes098","button/cta","https://21st.dev/@felipemenezes098/components/cta-01","Centered CTA band with headline, supporting line, and prominent buttons"),
    ("Apple Tahoe Liquid Glass Button","Hossain Jahed","button/cta","https://21st.dev/@jahed/components/apple-tahoe-liquid-glass-button","Translucent glass pill with specular highlight and blur backdrop"),
    ("Grid Feature Cards","Shaban","features","https://21st.dev/@shaban/components/grid-feature-cards","Uniform icon-card grid with title and short copy on light borders"),
    ("Feature Section with Card Gradient","Manu Arora","features","https://21st.dev/@manuarora700/components/feature-section-with-card-gradient","Gradient-wash cards with spotlight hover feel and icon-led rows"),
    ("Globe Feature Section","Ruixen","features","https://21st.dev/@ruixen.ui/components/globe-feature-section","Copy paired with a rotating globe or orbit visual and feature bullets"),
    ("Feature Spotlight","xevrion","features","https://21st.dev/@xevrion/components/xevrion-feature-spotlight","Cursor-tracking spotlight highlight sweeping across card surfaces"),
    ("Floating Glassmorphic Navbar with Morphing Pill Indicator","themeocean","navigation/footer","https://21st.dev/@themeocean/components/floating-glassmorphic-navbar-with-morphing-pill-indicator","Floating frosted bar with animated pill morphing between links"),
    ("Navbar with Theme Toggle","shadcnui-blocks","navigation/footer","https://21st.dev/@shadcnui-blocks/components/navbar-02","Logo, link row, CTA and theme toggle in a sticky top bar"),
    ("Footer with Big Wordmark","Vilqor","navigation/footer","https://21st.dev/@vilqor/components/wordmark-footer","Giant brand wordmark dominating the footer base under link columns"),
    ("Stacked Circular Footer","Arihant jain","navigation/footer","https://21st.dev/@arihantcodes_1f7b8c4d/components/stacked-circular-footer","Stacked circular architectural footer composition with bold geometry"),
    ("Newsletter Signup Footer","7Ovr - Oliver","navigation/footer","https://21st.dev/@olewandowski1/components/footer-3","Email capture block integrated into a muted footer link grid"),
    ("Photo Deck","Sajad Entesari","gallery","https://21st.dev/@sajad/components/photo-deck","Stacked photo cards with slight rotation offsets and swipe feel"),
    ("Layout Grid","Manu Arora","gallery","https://21st.dev/@manuarora700/components/layout-grid","Masonry-like mixed-size grid with hover reveal of expanded detail"),
    ("Interactive Image Accordion","Le Thanh","gallery","https://21st.dev/@minhxthanh/components/interactive-image-accordion","Horizontal accordion panels where the active panel expands"),
    ("Hover Expand Gallery","Kedhareswer Naidu","gallery","https://21st.dev/@kedhareswer/components/hover-expand-gallery","Row of images expanding on hover with caption reveal"),
    ("Clean and Minimal Sign In","Preet Suthar","forms","https://21st.dev/@preetsuthar17/components/clean-minimal-sign-in","Single-column centered card with labelled inputs and restrained neutrals"),
    ("Split Sign In Form","Diar Muradi","forms","https://21st.dev/@diarmuradi/components/sign-in-3","Split panel with form on one side and visual panel on the other"),
    ("Login Card","Ruixen","forms","https://21st.dev/@ruixen.ui/components/login-card","Compact card form with social buttons, divider, soft shadow"),
    ("Contact Card","Shaban","forms","https://21st.dev/@shaban/components/contact-card","Card-contained contact fields with clear labels and one primary submit"),
    ("Text Effect","Julien Thibeaut","text","https://21st.dev/@ibelick/components/text-effect","Per-word reveal presets with fade, blur, and rise entrance"),
    ("Text Rotate","Daniel Petho","text","https://21st.dev/@danielpetho/components/text-rotate/landing-hero","Inline word rotator inside a headline with vertical swap"),
    ("Word Pull Up","Dillion Verma","text","https://21st.dev/@dillionverma/components/word-pull-up","Words pull up with stagger and blur fade in large display headings"),
    ("Morphing Text","Dillion Verma","text","https://21st.dev/@dillionverma/components/morphing-text","Liquid morph and blur transition between successive words in place"),
    ("Blur Reveal","tom","text","https://21st.dev/@tom_ui/components/blur-reveal","Blur-to-sharp reveal on headline words with soft focus-in motion"),
    ("Dark Gradient Background","Jatin Yadav","minimal/dark/clean","https://21st.dev/@jatin-yadav05/components/dark-gradient-background","Near-black base with soft radial and linear glow behind white type"),
    ("Dark Grid","Liana Pepanyan","minimal/dark/clean","https://21st.dev/@lyanchouss/components/dark-grid","Dark bento-style grid with monochrome tiles and low-saturation accents"),
    ("Feature Sections Dark Theme","prebuiltui","minimal/dark/clean","https://21st.dev/@prebuiltui/components/feature-sections/features-section-dark-theme","Dark-theme feature cards with muted borders and restrained glow"),
    ("Footer Modern Minimal","prebuiltui","minimal/dark/clean","https://21st.dev/@prebuiltui/components/footer-1/modern-minimal-footer","Sparse footer with small links, hairline dividers, generous whitespace"),
]

# Wave 2 — more public 21st categories (announcements to footers).
TWENTYFIRST_WAVE2 = [
    ("Astryx Banner","Astryx","announcements","https://21st.dev/@Astryxdesign/components/astryx-banner/dismissable","Full-width status banner with icon, action, dismiss, status colours"),
    ("Banner","Dice UI","announcements","https://21st.dev/@diceui/components/banner","Dismissible announcement with stacking priority queue"),
    ("Roller Blind Announcement Bar","DeliverWebsite","announcements","https://21st.dev/@deliverwebsite/components/roller-blind-announcement-bar","Top bar drops like a roller blind when its cord is pulled"),
    ("Sticky Banner","Manu Arora","announcements","https://21st.dev/@manuarora700/components/sticky-banner","Announcement pinned to viewport top while content scrolls beneath"),
    ("Cinematic Logo Cloud","NexusUI","clients","https://21st.dev/@support_596fe4b8/components/cinematic-logo-cloud","Greyscale wordmark row with staggered blur-fade entrance"),
    ("Infinite Slider","Julien Thibeaut","clients","https://21st.dev/@ibelick/components/infinite-slider","Seamless logo strip with edge fade and pause on hover"),
    ("Logo Cloud 2","Shaban","clients","https://21st.dev/@shaban/components/logo-cloud-2","Static responsive grid of muted logos under a trust heading"),
    ("Ruler Carousel","Isaiah","clients","https://21st.dev/@isaiahbjork/components/ruler-carousel","Logo carousel marked like ruler ticks past a fixed centre indicator"),
    ("Comparison Table","Mohammad Shehadeh","comparisons","https://21st.dev/@mohammadshehadeh/components/comparison-02","Feature-by-plan table, check and cross cells, sticky header"),
    ("Us vs Them Comparison","7Ovr - Oliver","comparisons","https://21st.dev/@olewandowski1/components/comparison-2","Muted competitor column versus brand benefits column with ticks"),
    ("Before After Slider","Saurabh","comparisons","https://21st.dev/@starc007/components/beui-before-after-slider","Draggable divider revealing before and after images"),
    ("Paired Bars","Evgeny Shilov","comparisons","https://21st.dev/@eugeneshilow/components/paired-bars","Mirrored horizontal bars comparing two values per row"),
    ("Floating Dock","Manu Arora","docks","https://21st.dev/@manuarora700/components/floating-dock","Centred floating pill dock whose icons magnify near the cursor"),
    ("Dock","Julien Thibeaut","docks","https://21st.dev/@ibelick/components/dock","Minimal macOS-style magnification dock with distance-based scaling"),
    ("3D Frosted Glass Dock","kurome","docks","https://21st.dev/@ghufrnainun/components/3d-frosted-glass-dock","Frosted translucent bar with 3D tilt and spring physics"),
    ("Magnetic Dock","Mehi","docks","https://21st.dev/@rmahammad/components/magnetic-dock","Dock icons attracted toward the pointer with elastic return"),
    ("FAQ Accordion Section","Bundui.io","faqs","https://21st.dev/@bundui/components/faq1","Centered narrow column with hairline expandable rows"),
    ("Tabbed FAQ Accordion","Diar Muradi","faqs","https://21st.dev/@diarmuradi/components/faq-14","Sidebar topic tabs beside accordion with helpful voting"),
    ("Searchable FAQ Accordion","Cnippet","faqs","https://21st.dev/@cnippet-dev/components/v-accordion-11","Live search filtering questions above an accordion"),
    ("Details Accordion","Dmitry","faqs","https://21st.dev/@goosen-x/components/gooseui-details-accordion","Clean native-details accordion rows with rotating marker"),
    ("gradient corporate","pau","gradients","https://21st.dev/@izzkidofficial/components/gradient-corporate","Pure-CSS soft white and grey wash with blur and film grain"),
    ("Bloom Field gradient","rafael","gradients","https://21st.dev/@rafaelferrs/components/bloom-field-gradient","Diffuse multi-colour radial blooms behind text at low contrast"),
    ("Deep Horizon","Serafim","gradients","https://21st.dev/@serafimcloud/components/deep-horizon","Dark horizon gradient brighter at the lower edge for hero backdrops"),
    ("Background Gradient","Manu Arora","gradients","https://21st.dev/@manuarora700/components/background-gradient","Animated gradient glow tracing a card border and halo"),
    ("Masonry Lightbox","Ayushmaan Singh","images","https://21st.dev/@ayushmxxn/components/masonry-lightbox","Variable-height masonry grid opening into an animated lightbox"),
    ("Hover Expand Gallery","Kedhareswer Naidu","images","https://21st.dev/@kedhareswer/components/hover-expand-gallery","Hairline panels expanding on hover to reveal image and caption"),
    ("Image Compare","kuratlielia","images","https://21st.dev/@kuratlielia/components/image-compare","Before and after pair split by a draggable handle"),
    ("Hover Image Gallery","Isaiah","images","https://21st.dev/@isaiahbjork/components/hover-image-gallery","Overlapping offset images scaling forward on hover"),
    ("World Map","Manu Arora","maps","https://21st.dev/@manuarora700/components/world-map","Dotted world continents with animated arcs between city points"),
    ("COBE Globe","shuding","maps","https://21st.dev/@shuding/components/cobe-globe","Small rotating 3D dotted globe with markers and arcs"),
    ("Expand Map","Jatin Yadav","maps","https://21st.dev/@jatin-yadav05/components/expand-map","Compact map card expanding into a larger interactive view"),
    ("Map Basic Markers","Anmoldeep Singh","maps","https://21st.dev/@mapcn/components/map/basic-markers","Tile map with round markers, tooltips, and popup cards"),
    ("Marquee","Dillion Verma","marquees","https://21st.dev/@dillionverma/components/marquee","Infinite card track with CSS duration and gap variables"),
    ("Toolchain Marquee","johnmamanao","marquees","https://21st.dev/@johnmamanao/components/toolchain-marquee","Two badge rows scrolling in opposite directions"),
    ("Infinite Ribbon","Edwin Vakayil","marquees","https://21st.dev/@edwinvakayil/components/infinite-ribbon","Continuous ribbon strip of text or logos looping seamlessly"),
    ("3D Marquee","Manu Arora","marquees","https://21st.dev/@manuarora700/components/3d-marquee","Perspective-tilted card grid scrolling in rows like a moving wall"),
    ("Scroll Fade Area","reuno-ui","scroll-areas","https://21st.dev/@reuno-ui/components/skiper87","Fixed-height list fading at top and bottom edges while scrolling"),
    ("Scroll Area","shadcn","scroll-areas","https://21st.dev/@shadcn/components/scroll-area","Custom thin scrollbar over a clipped scrollable panel"),
    ("HeroUI Scroll Shadow","Hero Ui","scroll-areas","https://21st.dev/@hero_ui/components/heroui-scroll-shadow/visibility-change","Edge gradient shadows appearing only when more content exists"),
    ("Sticky Scroll","ui layout","scroll-areas","https://21st.dev/@uilayout.contact/components/sticky-scroll","Scrolling text column beside a pinned visual that swaps per item"),
    ("Shader Animation","Ali Imam","shaders","https://21st.dev/@designali-in/components/shader-animation","Full-bleed animated fluid and noise gradient canvas behind hero"),
    ("Neural Noise","Ali Imam","shaders","https://21st.dev/@designali-in/components/neural-noise","Organic neural-web noise shader with soft colour drift"),
    ("DitheredShaderBackground","Dhileep Kumar GM","shaders","https://21st.dev/@dhileepkumargm/components/dithered-shader-background-1","Retro ordered-dither gradient melting between tones"),
    ("Waves Shaders Homlu UI","Vlad Vovk","shaders","https://21st.dev/@senommu/components/waves-shaders-homlu-ui","Flowing layered wave bands in a single hue family"),
    ("KPI Stat Card","Emirhan Albayrak","stats-kpis","https://21st.dev/@emiralbayrak038/components/kpi-stat-card","KPI tiles with count-up number, delta badge, and sparkline"),
    ("Stats Band","Mohammad Shehadeh","stats-kpis","https://21st.dev/@mohammadshehadeh/components/stats-01","Four large count-up numbers in a ruled band with deltas"),
    ("Number Ticker Real-Time Metrics Counter","ShadcnSpace","stats-kpis","https://21st.dev/@shadcnspace/components/number-ticker-05","Oversized live-incrementing number with pulsing active dot"),
    ("Statistics KPI Summary Cards","ShadcnSpace","stats-kpis","https://21st.dev/@shadcnspace/components/statistics-01","Compact admin cards for earnings, orders, and weekly sales"),
    ("Stepper","kevingirelli","steppers","https://21st.dev/@kevingirelli/components/stepper","Accessible horizontal progress with completed, current, and upcoming nodes"),
    ("Process Stepper","floo.design","steppers","https://21st.dev/@floodesign/components/process-stepper-line-art","Scroll-pinned five-step process with a stretching liquid pill"),
    ("Vertical How It Works Timeline","LN","steppers","https://21st.dev/@ln-dev7/components/how-it-works-02","Vertical dashed rail with numbered nodes and an icon per step"),
    ("Onboarding Stepper","Emirhan Albayrak","steppers","https://21st.dev/@emiralbayrak038/components/onboarding-stepper","Guided onboarding progress with stage titles and completion states"),
    ("Weather Widget","vijayksingh","widgets","https://21st.dev/@vijayksingh/components/weather","Dot-matrix sky by time of day with hourly strip and 7-day range"),
    ("Calculator Widget","Aadi","widgets","https://21st.dev/@aadixc0de/components/calculator-widget","Compact embedded calculator keypad card with display"),
    ("Cookie Consent","Mohammad Shehadeh","widgets","https://21st.dev/@mohammadshehadeh/components/cookie-consent","Bottom consent banner with accept, decline, and preferences"),
    ("Feedback Widget","f0rextasy","widgets","https://21st.dev/@f0rextasy/components/feedback-widget","Floating feedback panel expanding from the corner"),
    ("Login Split Screen","LaviKatiyar","sign-in","https://21st.dev/@lavikatiyar/components/login","Split screen form left and promotional panel right"),
    ("Clean and Minimal Sign In","Preet Suthar","sign-in","https://21st.dev/@preetsuthar17/components/clean-minimal-sign-in","Centered bare card on a plain background with one primary button"),
    ("Magic Link Sign In","shadcn","sign-in","https://21st.dev/@shadcn/components/auth-6","Email-first login offering a magic link instead of a password"),
    ("Sign In Card","Ruixen","sign-in","https://21st.dev/@ruixen.ui/components/sign-in-card","Elevated card with social buttons, divider, and labelled inputs"),
    ("Footer with Big Wordmark Wave 2","Vilqor","footers-fresh","https://21st.dev/@vilqor/components/wordmark-footer","Multi-column links above a giant cropped brand wordmark"),
    ("Footer With Newsletter","Theo Balick","footers-fresh","https://21st.dev/@balick/components/footer-01","Brand and newsletter columns plus oversized background lettering"),
    ("Rounded Top Footer","Mohammad Shehadeh","footers-fresh","https://21st.dev/@mohammadshehadeh/components/footer-02","Footer panel with large rounded top corners overlapping content"),
    ("Hills Landscape Footer with CTA","Kedhareswer Naidu","footers-fresh","https://21st.dev/@kedhareswer/components/meadow-rise-footer","Serif CTA headline over layered painted hill ridges fading into haze"),
]

# From the ThreeUI public-catalog research pass (Community entries only).
THREEUI = [
    ("Sylva","ThreeUI Community","landing","https://threeui.com/hero/sylva-hero","Living-world hero with moss, flowers, pollen, butterfly, and liquid-metal controls"),
    ("Complete Shelf","ThreeUI Community","landing","https://threeui.com/hero/complete-shelf-landing-page","Working Volumes bookshelf page, seven tools, editorial interface, authored Three.js shelf"),
    ("Bestsellers Book Showcase","ThreeUI Community","landing","https://threeui.com/hero/bestsellers-book-showcase","Field Manuals showcase with editorial layout, authored motion, embedded media"),
    ("Kage","ThreeUI Community","landing","https://threeui.com/landing-pages/kage-landing-page","Japanese temple night experience with lanterns, sakura, and scroll scenes"),
    ("Sketchbook","ThreeUI Community","landing","https://threeui.com/landing-pages/meng-to-sketchbook-landing-page","Singapore sketchbook portfolio with illustrated plates, page turns, and magnifier"),
    ("Predictive Arc","ThreeUI Community","background","https://threeui.com/backgrounds/predictive-arc","Family of arc, signal, ribbon, void, and halftone background scenes"),
    ("Liquid Form","ThreeUI Community","background","https://threeui.com/backgrounds/liquid-form","Centered silver ray-marched liquid form with pointer camera drift"),
    ("CRT","ThreeUI Community","background","https://threeui.com/backgrounds/crt","Curved-glass CRT tube with boot terminal and signal-fault scenes"),
    ("Globe / Energy Orb","ThreeUI Community","background","https://threeui.com/backgrounds/energy-orb","Layered FBM energy sphere with rim glow and depth-aware star field"),
    ("Stream Convergence","ThreeUI Community","background","https://threeui.com/backgrounds/stream-convergence","Three chromatically separated violet wavefronts over a fluid field"),
    ("Bell Field","ThreeUI Community","background","https://threeui.com/backgrounds/bell-field","Chladni bell-mode nodal patterns with strike rings and rising embers"),
    ("Flow Field","ThreeUI Community","background","https://threeui.com/backgrounds/flow-field","Warm simplex-noise flow with amber particle trails and pointer repulsion"),
    ("Ribbon Field","ThreeUI Community","background","https://threeui.com/backgrounds/ribbon-field","Cyan to purple ribbon field through an animated dot matrix"),
    ("Liquid Metal Button","ThreeUI Community","buttons","https://threeui.com/buttons/liquid-metal-button","Prismatic liquid-metal pill, orb, and play-circle with pointer bloom"),
    ("Plasma Button","ThreeUI Community","buttons","https://threeui.com/buttons/star-portal/plasma-button","Deep-blue field with a luminous plasma button and authored shader pair"),
    ("Ignition Button","ThreeUI Community","buttons","https://threeui.com/buttons/star-portal/ignition-button","Ambient field with a tactile ignition-style control"),
    ("Thinking Button","ThreeUI Community","buttons","https://threeui.com/buttons/star-portal/thinking-button","Luminous blue trace orbiting a softly raised blue button"),
    ("Sliding Text CTA","ThreeUI Community","buttons","https://threeui.com/buttons/sliding-text-cta","Dark pill whose label slides, blurs, and resolves on hover — ideal static pattern"),
    ("Gradient CTA","ThreeUI Community","buttons","https://threeui.com/buttons/gradient-cta","Sunlit amber pill with inset highlights and rising hover sheen"),
    ("Spinning Border Button","ThreeUI Community","buttons","https://threeui.com/buttons/spinning-border-button","Graphite CTA with a rotating white border beam on hover"),
    ("Lumen CTA","ThreeUI Community","buttons","https://threeui.com/buttons/lumen-cta","Violet-to-lilac gradient pill with hairline highlight and soft glow"),
    ("Sylva Living World","ThreeUI Community","scene","https://threeui.com/three-js/sylva-living-world","Procedural moss-root world with ferns, pollen, scan light, and butterfly"),
    ("Temple Night","ThreeUI Community","scene","https://threeui.com/three-js/temple-night","Kyoto mountain temple at night with rain, mist, leaves, and bloom"),
    ("Bookshelf","ThreeUI Community","scene","https://threeui.com/three-js/bookshelf","Seven-volume shelf with room carousel, foil covers, opening and page-turn"),
    ("Landscape","ThreeUI Community","scene","https://threeui.com/three-js/landscape","Procedural terrain across light, sky, fog, rain, lightning, snow, and grass states"),
    ("Woven Cloth","ThreeUI Community","scene","https://threeui.com/three-js/woven-cloth","Verlet woven cloth with typography printed into deforming textile"),
    ("Ember Storm","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/ember-storm","Large ember vortex with additive heat grading and flicker"),
    ("Nebula","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/nebula","Indigo FBM nebula with pointer drift, breathing light, and vignette"),
    ("Warp Field","ThreeUI Community","scene","https://threeui.com/three-js/warp-field","Hero warp of emerald additive streaks and luminous tiles in deep-space fog"),
    ("Typography Vortex","ThreeUI Community","text","https://threeui.com/text-animation/typography-vortex","Rotating glyph rings with pointer dissolution, dust, and click suction"),
    ("Semantic Bloom","ThreeUI Community","text","https://threeui.com/text-animation/semantic-bloom","Viscous particle organism drawn toward wordmark letters"),
    ("Particle Wordmark","ThreeUI Community","text","https://threeui.com/text-animation/particle-wordmark","Wordmark materializing from seeded drifting dots and squares"),
    ("Neon Typography","ThreeUI Community","text","https://threeui.com/text-animation/neon-sign","Hand-shaped neon lettering with slow breath and electrical flicker"),
    ("Morphing Glyph Cloud","ThreeUI Community","text","https://threeui.com/text-animation/globe-study/morphing-glyph-cloud","Glyphs morphing between radial symbol silhouettes with pointer repulsion"),
    ("Cloth Study","ThreeUI Community","text","https://threeui.com/text-animation/globe-study/cloth-study","Verlet letter-sheet hanging from pegs, glyphs shearing with the weave"),
    ("Gallery","ThreeUI Community","ui","https://threeui.com/ui-elements/gallery","Sixteen curved editorial panels orbiting on a cylindrical rail over paper grid"),
    ("Animated Top Dock","ThreeUI Community","ui","https://threeui.com/css/animated-top-dock","Proximity-spring dock in command-bar, pixel-terminal, and glass-rail variants"),
    ("Brand Orbs","ThreeUI Community","ui","https://threeui.com/ui-elements/brand-orbs","Brand marks rendered as small dot orbs for status and loading"),
    ("Skeuomorphic Toggle","ThreeUI Community","ui","https://threeui.com/ui-elements/skeuomorphic-toggle","Tactile switch with flat, glass, and shader treatments, keyboard switching"),
    ("Performance Gauges","ThreeUI Community","css","https://threeui.com/css/performance-gauges","Tachometer and dial instruments with polar ticks and needle sweep"),
    ("Uplink Loader","ThreeUI Community","css","https://threeui.com/css/uplink-loader","Secure-uplink loader with stepped progress, telemetry ticks, and scanlines"),
    ("Engraved Certificate","ThreeUI Community","ui","https://threeui.com/ui-elements/engraved-certificate","Engraved plate field with dual guilloche rosettes and drifting camera states"),
]

# Wave 2 — additional unique ThreeUI Community families (duplicates of wave 1 omitted).
THREEUI_WAVE2 = [
    ("Water Element","ThreeUI Community","background","https://threeui.com/backgrounds/elements/elemental-water","Refracted mark, pointer ripples, cyan depth, suspended particles"),
    ("Lightning Element","ThreeUI Community","background","https://threeui.com/backgrounds/elements/elemental-lightning","Violet arcs crawling around a contour, pointer proximity storm"),
    ("Fire Element","ThreeUI Community","background","https://threeui.com/backgrounds/elements/elemental-flame","Noise flame ribbons and rising embers from a mark edge"),
    ("Condensation","ThreeUI Community","background","https://threeui.com/backgrounds/elements/condensation","Droplets grow, merge, fall, and resolve into splash rings"),
    ("Generative Tree","ThreeUI Community","background","https://threeui.com/backgrounds/elements/generative-tree","Painterly tree with pointer-wind sway and ambient motes"),
    ("Constellation Field","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field","Particle network family with gateways and line fields"),
    ("Particle Network","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field/particle-network","Sharp thin-stroke network with crisp retina trails"),
    ("Gateway Flow","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field/gateway-flow","Black-stage streaming gateway trajectories"),
    ("Connectivity Graph","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field/connectivity-graph","Light-mode connectivity graph with animated node links"),
    ("Interface Lines","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field/interface-lines","Faint line-field for dense system UI stages"),
    ("Defense Lines","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field/defense-lines","Crimson defense-line field behind a high-contrast hero"),
    ("Topo Field","ThreeUI Community","background","https://threeui.com/backgrounds/constellation-field/topo-field","Topography with flowing elevation bands"),
    ("Portal Field","ThreeUI Community","background","https://threeui.com/backgrounds/portal-field","Five ambient portal fields across Three.js, WebGL, and Canvas"),
    ("Cloud Field","ThreeUI Community","background","https://threeui.com/backgrounds/portal-field/cloud-field","Raw-WebGL cloud migration background"),
    ("Laser","ThreeUI Community","background","https://threeui.com/backgrounds/matrix-field","Matrix junction, atmospheric blade, vanishing array, halftone relay"),
    ("Structure Flow","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow","Thirteen Three.js field studies: domes, horizons, topology, fluid, embers"),
    ("Emerald Horizon","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/emerald-horizon","Emerald shader glow from an organic moving horizon"),
    ("Orbital Sphere","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/orbital-sphere","Violet particle sphere with encrypted orbital rings and data nodes"),
    ("Dot Matrix","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/dot-matrix","Cyan breathing dot matrix with radial fade and pointer drift"),
    ("Logic Core","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/logic-core","Isometric platform and logic core with orbiting nodes"),
    ("Topology Field","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/topology-field","Rotating topology graph with connections and point pulses"),
    ("Flux Vortex","ThreeUI Community","scene","https://threeui.com/three-js/structure-flow/flux-vortex","Blooming particle vortex with spiral filaments and post glow"),
    ("Character Carousel","ThreeUI Community","ui","https://threeui.com/ui-elements/character-carousel","Light filmstrip and dark wave editorial card carousels"),
    ("Character Filmstrip","ThreeUI Community","ui","https://threeui.com/ui-elements/character-carousel/character-filmstrip","Framed portraits, numbered footers, paper grain, perspective rail"),
    ("Character Wave","ThreeUI Community","ui","https://threeui.com/ui-elements/character-carousel/character-wave","Dark dimensional wave of colored tiles, horizontal to vertical responsive"),
    ("Diagnostics Panel","ThreeUI Community","ui","https://threeui.com/ui-elements/diagnostics-panel","Layered planes, node cubes, and flowing mesh diagnostics"),
    ("Wireframe Forms","ThreeUI Community","ui","https://threeui.com/ui-elements/wireframe-forms","Rotating cube, crossed cylinders, and nested sphere wireframes"),
    ("Article Headings","ThreeUI Community","text","https://threeui.com/text-animation/article-headings","Chromatic intro, particle wordmark, and audio identity lockup"),
    ("Intro Text","ThreeUI Community","text","https://threeui.com/text-animation/article-headings/threeui-intro","Chromatic wordmark assembly opening beat"),
    ("Audio Wordmark","ThreeUI Community","text","https://threeui.com/text-animation/article-headings/audio-wordmark","Circular audio-bar fields with wordmark and icon lockup"),
    ("Koi Studies","ThreeUI Community","css","https://threeui.com/css/koi-studies","Three-koi card stack with CSS 3D tilt, pixel reveals, and halftone"),
]

PREVIEW = {
    "bento": "bento", "hero": "aurora", "pricing": "trustpanel", "testimonials": "quotes",
    "background": "field", "dashboard": "dashboard", "button/cta": "buttons",
    "features": "bento", "navigation/footer": "dock", "gallery": "shelf",
    "forms": "dashboard", "text": "swiss", "minimal/dark/clean": "aurora",
    "editorial": "shelf", "webgl": "field", "dock": "dock", "buttons": "buttons",
    "scene": "field", "landing": "shelf", "ui": "dock", "css": "dashboard",
    "announcements": "ticker", "clients": "trustpanel", "comparisons": "dashboard",
    "docks": "dock", "faqs": "swiss", "gradients": "aurora", "images": "shelf",
    "maps": "field", "marquees": "quotes", "scroll-areas": "dashboard", "shaders": "field",
    "stats-kpis": "dashboard", "steppers": "swiss", "widgets": "dashboard",
    "sign-in": "dashboard", "footers-fresh": "dock",
}

def preview_html(kind, title):
    esc = html.escape(title)
    if kind == "bento":
        return '<div class="mock bento" aria-hidden="true"><div>Priority<br><b>Pattern</b></div><div>Metric</div><div>Checklist</div><div>Link →</div></div>'
    if kind == "aurora":
        return f'<div class="mock aurora" aria-hidden="true"><h3>{esc}</h3><div class="searchmock"><span>Search…</span><span>Go</span></div></div>'
    if kind == "trustpanel":
        return '<div class="mock trustpanel" aria-hidden="true"><div class="mini">Basic<b>—</b></div><div class="mini featured">Featured<b>★</b></div><div class="mini">Pro<b>—</b></div></div>'
    if kind == "quotes":
        card = '<div class="quote-card"><b>Reader</b>Clear dates, official links, no noise.</div>'
        return f'<div class="mock quotes" aria-hidden="true"><div class="quote-track">{card*4}</div></div>'
    if kind == "field":
        return f'<div class="mock field" aria-hidden="true"><span>{esc}</span></div>'
    if kind == "dashboard":
        return '<div class="mock dashboard" aria-hidden="true"><div class="side"><i></i><i></i><i></i></div><div class="dash-main"><div class="kpi">LIVE<strong>128</strong></div><div class="kpi">RESULTS<strong>42</strong></div><div class="kpi">CARDS<strong>17</strong></div><div class="chart"><i></i><i></i><i></i><i></i><i></i></div></div></div>'
    if kind == "buttons":
        return '<div class="mock buttons" aria-hidden="true"><span>Primary</span><span>Ghost</span></div>'
    if kind == "dock":
        return '<div class="mock dock" aria-hidden="true"><div class="glassdock"><i></i><i></i><i></i></div></div>'
    if kind == "shelf":
        return '<div class="mock shelf" aria-hidden="true">' + '<i class="book"></i>' * 7 + '</div>'
    return f'<div class="mock swiss" aria-hidden="true"><small>PATTERN</small><h3>{esc}</h3></div>'

def make_entry(src, item):
    title, author, category, url, pattern = item
    slug = url.rstrip("/").split("/")[-1]
    kind = PREVIEW.get(category, "swiss")
    prompt = (
        f"Recreate the public pattern '{title}' by {author} ({category}) as an original static HTML/CSS component for SarkariJobs+. "
        f"Pattern: {pattern}. Use SarkariJobs+ tokens (--saffron #FF9933, --green #138808, --navy #172B4D, --bg-dark #0A1128, --off-white #F5F7FA, radius 20px). "
        f"Preserve real links, dates, logos, and source attribution; never invent facts. Make it responsive, keyboard accessible, with visible focus and prefers-reduced-motion support. No framework, bundler, paid asset, or copied source. Source pattern: {url}"
    )
    return {
        "id": f"{src}-{slug}",
        "source": src,
        "title": title,
        "author": author,
        "category": category,
        "url": url,
        "pattern": pattern,
        "preview": kind,
        "prompt": prompt,
    }

entries = [make_entry("21st", item) for item in TWENTYFIRST]
entries += [make_entry("21st", item) for item in TWENTYFIRST_WAVE2]
entries += [make_entry("threeui", item) for item in THREEUI]
entries += [make_entry("threeui", item) for item in THREEUI_WAVE2]
_seen = set()
_unique = []
for _e in entries:
    if _e["url"] not in _seen:
        _seen.add(_e["url"])
        _unique.append(_e)
entries = _unique

cards = []
for e in entries:
    cards.append(f"""<article class="stack-card" data-source="{e['source']}" data-text="{html.escape((e['title']+' '+e['category']+' '+e['author']).lower())}">
      <div class="stack-head"><span class="badge">{html.escape(e['source'])} · {html.escape(e['category'])}</span><h2>{html.escape(e['title'])}</h2><p>{html.escape(e['pattern'])}.</p><p class="author">by {html.escape(e['author'])}</p></div>
      <div class="preview small">{preview_html(e['preview'], e['title'])}</div>
      <div class="stack-actions"><button type="button" class="copy" data-prompt="{html.escape(e['prompt'], quote=True)}">Copy prompt</button><a class="copy secondary source-link" href="{html.escape(e['url'], quote=True)}" target="_blank" rel="noreferrer">View pattern</a></div>
    </article>""")

page = f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>SarkariJobs+ {len(entries)} Pattern Stack</title>
<link rel="stylesheet" href="styles.css">
<style>
body{{background:#f5f7fa}}
.stack-hero{{padding:52px 0 8px}}
.stack-hero h1{{font-size:clamp(2rem,5vw,3.4rem);letter-spacing:-.055em;line-height:1.05;margin:14px 0 10px;color:#0a1128}}
.stack-hero p{{color:#5e6b80;max-width:760px;line-height:1.65}}
.stack-grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(285px,1fr));gap:18px;padding:26px 0 60px}}
.stack-card{{background:#fff;border:1px solid #dfe6f0;border-radius:20px;overflow:hidden;box-shadow:0 16px 40px -24px rgba(18,35,66,.3);display:flex;flex-direction:column}}
.stack-head{{padding:18px 20px 4px}}
.badge{{display:inline-flex;background:#eef3fb;border:1px solid #cfd9ec;color:#172b4d;border-radius:999px;padding:5px 9px;font-size:.66rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase}}
.stack-card[data-source="threeui"] .badge{{background:#fff4ec;border-color:#fed7aa;color:#9a4d00}}
.stack-head h2{{font-size:1.08rem;letter-spacing:-.03em;margin:11px 0 6px;color:#0a1128;line-height:1.25}}
.stack-head p{{margin:0;color:#5e6b80;font-size:.87rem;line-height:1.55}}
.stack-head .author{{font-size:.74rem;font-weight:700;color:#94a3b8;margin-top:8px}}
.preview.small{{height:150px;margin:14px 16px}}
.stack-actions{{display:flex;gap:8px;flex-wrap:wrap;padding:4px 20px 18px;margin-top:auto}}
.stack-actions .copy{{padding:10px 13px;font-size:.8rem}}
.controls{{display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin-top:18px}}
</style></head>
<body>
<div class="tricolor"></div>
<header class="topbar"><div class="wrap"><a class="brand" href="../index.html">Sarkari<span>Jobs</span><em>+</em> Pattern Stack</a><nav><a href="./">Curated sheet</a><a href="../index.html">Homepage</a><a href="../FRONTEND_STYLE_GUIDE.md">Style guide</a></nav></div></header>
<main class="wrap">
<section class="stack-hero"><span class="eyebrow"><i></i> Public catalog research · local only</span>
<h1>{len(entries)} real patterns, prompts included.</h1>
<p>Each card links to its public catalog pattern on 21st.dev or ThreeUI. Prompts are original SarkariJobs+ implementation briefs written from the visible pattern — no locked prompt text or paid source is copied.</p>
<div class="controls"><button class="filter" type="button" data-f="all" aria-pressed="true">All</button><button class="filter" type="button" data-f="21st" aria-pressed="false">21st.dev</button><button class="filter" type="button" data-f="threeui" aria-pressed="false">ThreeUI</button><input class="search" id="q" type="search" aria-label="Search patterns" placeholder="Search 100 patterns…"></div>
</section>
<section class="stack-grid" id="grid">{''.join(cards)}</section>
</main>
<footer><div class="wrap"><p>Guardrail: preserve official links, dates, logos, and attribution. Never invent facts. Public patterns only; locked/Pro prompt text is never extracted.</p></div></footer>
<script>
const grid=document.getElementById('grid');const q=document.getElementById('q');let mode='all';
function apply(){{const needle=q.value.trim().toLowerCase();document.querySelectorAll('.stack-card').forEach(c=>{{const ok=(mode==='all'||c.dataset.source===mode)&&(!needle||c.dataset.text.includes(needle));c.classList.toggle('hidden',!ok);}});}}
document.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{{mode=b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));apply();}}));
q.addEventListener('input',apply);
async function copyText(text,button){{const original=button.textContent;button.textContent='Copying…';let ok=false;try{{await Promise.race([navigator.clipboard.writeText(text),new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),800))]);ok=true;}}catch{{const a=document.createElement('textarea');a.value=text;a.style.position='fixed';a.style.opacity='0';document.body.append(a);a.focus();a.select();ok=document.execCommand('copy');a.remove();}}button.textContent=ok?'Copied':'Copy failed';setTimeout(()=>button.textContent=original,1800);}}
document.querySelectorAll('[data-prompt]').forEach(b=>b.addEventListener('click',()=>copyText(b.dataset.prompt,b)));
</script>
</body></html>
"""

(HERE / "stack.html").write_text(page, encoding="utf-8")
(HERE / "catalog-100.json").write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"twentyfirst={len(TWENTYFIRST)} threeui={len(THREEUI)} total={len(entries)}")
