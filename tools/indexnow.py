"""Tell IndexNow search engines (Bing, Yandex and others) which pages changed in a deploy.

Usage: python tools/indexnow.py NEW_DIST PREVIOUS_DIST

A page changed when its title, description or text did. A new menu or a renamed script changes every
file, and an engine that is told about every page each time stops listening.
"""

import json
import re
import sys
import urllib.request
from pathlib import Path

SITE = 'https://gamedevsuperpowers.com/'
ENDPOINT = 'https://api.indexnow.org/indexnow'


def page_url(dist: Path, html: Path) -> str:
    path = html.relative_to(dist).parent.as_posix()
    return SITE if path == '.' else f'{SITE}{path}/'


def content(html: Path) -> list[str]:
    """What a reader and a search engine get from the page, without the markup around it."""
    page = html.read_text(encoding='utf-8')
    body = re.search(r'<main\b.*</main>', page, re.S)
    text = re.sub(r'<(script|style)\b.*?</\1>|<[^>]+>', ' ', body[0] if body else page, flags=re.S)
    head = re.findall(r'<title>.*?</title>|<meta name="(?:description|robots)"[^>]*>|<link rel="canonical"[^>]*>', page, re.S)
    return head + text.split()


def main() -> None:
    dist, previous = Path(sys.argv[1]), Path(sys.argv[2])
    keys = [p.stem for p in dist.glob('*.txt') if re.fullmatch(r'[0-9a-f]{32}', p.stem)]
    if len(keys) != 1:
        sys.exit(f'Expected one IndexNow key file in {dist}, found {len(keys)}')
    key = keys[0]

    listed = set(re.findall(r'<loc>([^<]+)</loc>', (dist / 'sitemap.xml').read_text(encoding='utf-8')))
    changed = []
    for html in sorted(dist.rglob('index.html')):
        url = page_url(dist, html)
        if url not in listed:
            continue
        old = previous / html.relative_to(dist)
        if not old.exists() or content(old) != content(html):
            changed.append(url)

    if not changed:
        print('No pages changed.')
        return

    body = json.dumps({
        'host': 'gamedevsuperpowers.com',
        'key': key,
        'keyLocation': f'{SITE}{key}.txt',
        'urlList': changed,
    }).encode()
    request = urllib.request.Request(
        ENDPOINT, data=body, headers={'Content-Type': 'application/json; charset=utf-8'}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        print(f'IndexNow answered {response.status} for {len(changed)} changed pages:')
    for url in changed:
        print(f'  {url}')


if __name__ == '__main__':
    main()
