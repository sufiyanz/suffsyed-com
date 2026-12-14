"""Shared writing-first navigation and the approved closing autograph."""
from html import escape

from agentfleet import PATH as FLEET_PATH


PRIMARY_NAV = (
    ("Future (Memo)", "/futurememo/", "writing"),
    ("About (Me)", "/about-me/", "about"),
)


def primary_links(current=""):
    return "".join(
        f'<a href="{url}"' + (' aria-current="page"' if key == current else "") + f'>{label}</a>'
        for label, url, key in PRIMARY_NAV
    )


def header(current="", home=False, introduction=None):
    lead = f'<p class="cover-description note-introduction">{escape(introduction)}</p>\n' if introduction else ""
    return f'''<header class="site-header{' gallery-masthead' if home else ''}">
{lead}<a class="site-autograph" href="/" aria-label="Suff Syed, home"><span class="signature-ink">
<img class="site-signature{' cover-signature' if home else ''}" src="/assets/suff-syed-signature.svg" width="350" height="148" alt="" fetchpriority="high">
</span></a>
<nav aria-label="Main navigation">{primary_links(current)}</nav></header>'''


def footer():
    return f'''<footer class="site-footer">
<p class="footer-note">An independent point of view.<br>Thanks for spending a little time here.</p>
<nav aria-label="Further reading">{primary_links()}
<a href="/futurememo/rss.xml">RSS</a><a href="#top">Back to top <span aria-hidden="true">↑</span></a></nav>
<a class="footer-signature" href="/" aria-label="Suff Syed, home"><span class="signature-ink">
<img src="/assets/suff-syed-signature-reversed.svg" width="350" height="148" alt="" loading="lazy">
</span></a>
<p class="footer-colophon">Independent writing</p>
<details class="footer-more"><summary>Elsewhere &amp; site notes</summary>
<nav aria-label="Site notes"><a href="/about-the-memo/">The memo</a><a href="/research/">The unfinished</a>
<a href="{FLEET_PATH}">AIternia</a><a href="/faqs/">FAQs</a><a href="/the-end-of-design-report/">The End of Design</a>
<a href="/store/">A coffee, perhaps</a><a href="/methods/">How to read the data</a>
<button type="button" class="analytics-settings" data-analytics-settings hidden>Analytics settings</button>
<a href="https://substack.com/@suffsyed">Substack ↗</a><a href="https://x.com/suff_syed">X ↗</a>
<a href="https://www.linkedin.com/in/suffsyed/">LinkedIn ↗</a></nav></details>
</footer>'''
