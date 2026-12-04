"""Download the demo's stock photos (Unsplash) once, so seeding and the demo work offline."""

from django.core.management.base import BaseCommand

from listings import stock_photos


class Command(BaseCommand):
    help = "Download the real stock photos used by the demo listings (needs internet once)."

    def handle(self, *args, **options):
        self.stdout.write(f"Saving to {stock_photos.stock_dir()}")
        fetched, failed = stock_photos.fetch_all(write=self.stdout.write)
        have = len(stock_photos.available())
        self.stdout.write(
            self.style.SUCCESS(f"{fetched} downloaded, {have}/{len(stock_photos.PHOTOS)} on disk.")
        )
        if failed:
            self.stdout.write(
                self.style.WARNING(f"Couldn't download: {', '.join(failed)}. Try again later.")
            )
