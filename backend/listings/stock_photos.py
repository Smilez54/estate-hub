"""
Real stock photos for the demo listings, from Pexels (free for personal and commercial use,
no attribution required: https://www.pexels.com/license/). Each photo's page is
https://www.pexels.com/photo/<id>/.

The photos are not stored in the repository. They are downloaded once, the first time
`seed_demo` (or `fetch_stock_photos`) runs on a machine with internet access, resized to
1600 px wide and kept in STOCK_PHOTO_DIR. After that everything works offline.

Every key lists a main photo and a backup; if one can't be downloaded, the next is tried.
"""

import io
import logging
import urllib.request
from pathlib import Path

from django.conf import settings

logger = logging.getLogger(__name__)

# key: Pexels photo ids to try in order (main, backup)
PHOTOS = {
    # Houses
    "house-modern-yard": (7587880, 8134820),
    "house-palms": (26859048, 31817157),
    "house-glass": (7546775, 8134820),
    "house-lake": (280222, 280229),
    "house-white-shutters": (280229, 280222),
    "house-big-tree": (4044784, 5071177),
    "house-front-tree": (5353875, 6835133),
    "house-brick-lawn": (4529496, 8031890),
    "house-pool": (1746876, 20200291),
    "house-concrete": (11018238, 8186510),
    # Townhouses and terraces
    "row-london": (30683447, 10628469),
    "row-houses": (10628469, 11018264),
    "row-trees": (11018264, 10628469),
    "townhouse-steps": (11018264, 30683447),
    "row-corner": (10628469, 30683447),
    # Apartment buildings
    "apt-balconies-sky": (29413255, 28668299),
    "apt-balconies": (28668299, 33230969),
    "apt-tall-trees": (20026002, 17411447),
    "apt-pattern": (19528239, 29413255),
    "apt-curved": (33230969, 17859056),
    "apt-facade": (17411447, 17859056),
    # Dubai
    "uae-marina-walk": (3769312, 4471199),
    "uae-marina-aerial": (29470811, 4471199),
    "uae-towers-water": (4471199, 3769312),
    "uae-towers-sunset": (5087052, 3769312),
    "uae-burj-skyline": (11755211, 5087052),
    "uae-skyline-night": (14749800, 5087052),
    # Pools
    "pool-plant": (1746876, 20200291),
    "pool-loungers": (20200291, 1746876),
    # Land
    "land-field-tree": (440731, 4112378),
    "land-open-field": (440731, 32112592),
    "land-countryside": (4112378, 440731),
    "land-dry-grass": (26840853, 4112378),
    "land-tree-line": (32112592, 4112378),
    # Living rooms
    "living-light": (4857757, 5570222),
    "living-window": (5570222, 4857757),
    "living-morning": (5825380, 4468806),
    "living-wood": (4846106, 4846450),
    "living-bright": (7214171, 5998023),
    "living-white-sofa": (5998023, 7214171),
    "living-empty": (4846450, 4846106),
    # Kitchens
    "kitchen-island": (1080721, 2724748),
    "kitchen-marble": (3718434, 3718505),
    "kitchen-white": (2724748, 1080721),
    "kitchen-wood-floor": (280232, 6489123),
    "kitchen-bright": (10827396, 6283970),
    # Bedrooms
    "bedroom-bright": (11125417, 6782567),
    "bedroom-sunset": (6782567, 6782574),
    "bedroom-linen": (7031718, 6312079),
    "bedroom-light": (6782574, 11125417),
    "bedroom-platform": (6312079, 7031718),
    "bedroom-window": (7060822, 4993092),
    # Bathrooms
    "bathroom-marble": (7031565, 1457847),
    "bathroom-vanity": (6980725, 7045358),
    "bathroom-tub": (1457847, 6207947),
    "bathroom-modern": (7045358, 6957087),
    "bathroom-soaking": (6207947, 7031565),
}

GROUPS = {
    "living": [k for k in PHOTOS if k.startswith("living-")],
    "kitchen": [k for k in PHOTOS if k.startswith("kitchen-")],
    "bedroom": [k for k in PHOTOS if k.startswith("bedroom-")],
    "bathroom": [k for k in PHOTOS if k.startswith("bathroom-")],
    "pool": [k for k in PHOTOS if k.startswith("pool-")],
    "land": [k for k in PHOTOS if k.startswith("land-")],
    "uae": [k for k in PHOTOS if k.startswith("uae-")],
}

WELCOME_PHOTO = "house-glass"
MAX_WIDTH = 1600


def stock_dir() -> Path:
    return Path(settings.STOCK_PHOTO_DIR)


def photo_path(key: str) -> Path:
    return stock_dir() / f"{key}.jpg"


def available() -> list[str]:
    """Keys of the photos already on disk."""
    return [key for key in PHOTOS if photo_path(key).is_file()]


def _download(photo_id: int) -> bytes:
    """One photo from the Pexels image CDN (public, no API key)."""
    url = (
        f"https://images.pexels.com/photos/{photo_id}/pexels-photo-{photo_id}.jpeg"
        f"?auto=compress&cs=tinysrgb&w={MAX_WIDTH}"
    )
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; EstateHub-demo-seed/1.0)",
            "Accept": "image/jpeg,image/*",
        },
    )
    with urllib.request.urlopen(request, timeout=45) as response:  # noqa: S310 (fixed https host)
        return response.read()


def _save_resized(data: bytes, path: Path) -> None:
    from PIL import Image

    with Image.open(io.BytesIO(data)) as img:
        img = img.convert("RGB")
        if img.width > MAX_WIDTH:
            img = img.resize((MAX_WIDTH, round(img.height * MAX_WIDTH / img.width)))
        path.parent.mkdir(parents=True, exist_ok=True)
        img.save(path, "JPEG", quality=82, optimize=True, progressive=True)


def ensure(key: str) -> Path | None:
    """The photo's file, downloading it first if needed. None if it can't be had."""
    path = photo_path(key)
    if path.is_file():
        return path
    if key not in PHOTOS or not getattr(settings, "STOCK_PHOTO_DOWNLOAD", True):
        return None
    for photo_id in PHOTOS[key]:
        try:
            _save_resized(_download(photo_id), path)
            return path
        except Exception as exc:  # network down, photo removed, not an image…
            logger.warning("Could not download stock photo %s (Pexels %s): %s", key, photo_id, exc)
    return None


def fetch_all(keys=None, write=print) -> tuple[int, list[str]]:
    """Download every (or the given) photo that isn't on disk yet."""
    fetched, failed = 0, []
    for key in keys or PHOTOS:
        if photo_path(key).is_file():
            continue
        if ensure(key):
            fetched += 1
            write(f"  ✓ {key}")
        else:
            failed.append(key)
            write(f"  ✗ {key}")
    return fetched, failed


def gallery_for(ptype: str, amenities, index: int, market_code: str = "") -> list[str]:
    """Related interior and feature photos for one listing, varied by its position."""

    def pick(group, offset=0):
        keys = GROUPS[group]
        return keys[(index + offset) % len(keys)]

    if ptype == "land":
        return [pick("land", 1), pick("land", 3)]
    keys = [pick("living"), pick("kitchen", 1), pick("bedroom", 2), pick("bathroom", 3)]
    if "swimming-pool" in amenities:
        keys.append(pick("pool"))
    if market_code == "ae" and ptype in {"condo", "duplex"}:
        keys.append(pick("uae", 2))  # the view
    return keys
