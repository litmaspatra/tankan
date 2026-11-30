// Google Analytics 4 page-view measurement for tankan.in. The GA4 property is
// linked to the site's Firebase project (measurement ID G-Q77V1M3M93). Loads
// the gtag library from googletagmanager.com (allowed by the site's CSP
// script-src) and sends the default page_view for each page. Advertising
// personalisation and Google signals are explicitly off, and no names, email
// addresses or phone numbers are collected - see privacy.html.
(function () {
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) {
        window.gtag = function () { window.dataLayer.push(arguments); };
    }
    window.gtag('js', new Date());
    window.gtag('config', 'G-Q77V1M3M93', {
        allow_google_signals: false,
        allow_ad_personalization_signals: false
    });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=G-Q77V1M3M93';
    document.head.appendChild(s);
})();
