"""
Demo data for `seed_demo`: US listings in real neighbourhoods (approximate area centres, not
real homes) with fictional people and street numbers, so the demo map looks real.

Listing tuple:
(title, type, purpose, city, state, lat, lng, address, price, beds, baths, garage, sqft,
 cover photo key (see stock_photos.py), amenity slugs, agent index)
"""

ADMIN = ("admin", "Admin#Estate2026")
AGENT_LOGINS = [("agent", "Agent#Demo2026"), ("agent2", "Agent2#Demo2026")]
BUYER_LOGINS = [("buyer", "Buyer#Demo2026"), ("buyer2", "Buyer2#Demo2026")]

# first, last, phone, licence, bio
AGENTS = [
    (
        "Sarah",
        "Mitchell",
        "+1 512 555 0101",
        "TX-RE-0718342",
        "Austin and Dallas specialist with 9 years helping first-time buyers.",
    ),
    (
        "Daniel",
        "Reyes",
        "+1 305 555 0102",
        "FL-SL-3318290",
        "Miami and Sun Belt condos, relocations and investment property.",
    ),
]

# first, last, preferred city, preferred type, max budget
BUYERS = [
    ("Emily", "Clarke", "Austin", "apartment", 650000),
    ("Marcus", "Hill", "Miami", "terrace", 900000),
]

LISTINGS = [
    (
        "Craftsman Home on a Quiet Street",
        "house",
        "sale",
        "Austin",
        "Texas",
        30.247,
        -97.75,
        "1408 Kinney Ave",
        875000,
        3,
        2,
        2,
        1850,
        "house-white-shutters",
        ["garage", "garden", "central-heating", "air-conditioning", "pet-friendly"],
        0,
    ),
    (
        "Hilltop Family Home with Pool",
        "house",
        "sale",
        "Austin",
        "Texas",
        30.351,
        -97.76,
        "4210 Ridgeview Dr",
        1450000,
        4,
        4,
        2,
        3400,
        "house-pool",
        ["swimming-pool", "garage", "fitted-kitchen", "ev-charging", "central-heating"],
        0,
    ),
    (
        "Uptown 2-Bed Condo",
        "apartment",
        "sale",
        "Dallas",
        "Texas",
        32.803,
        -96.799,
        "2525 McKinney Ave, Unit 1204",
        465000,
        2,
        2,
        1,
        1150,
        "apt-balconies-sky",
        ["gym", "concierge", "swimming-pool", "in-unit-laundry"],
        0,
    ),
    (
        "Montrose Townhouse",
        "terrace",
        "sale",
        "Houston",
        "Texas",
        29.744,
        -95.39,
        "812 Westheimer Rd",
        549000,
        3,
        3,
        2,
        2100,
        "townhouse-steps",
        ["garage", "balcony", "hoa", "air-conditioning"],
        0,
    ),
    (
        "Brickell Bay-View Condo",
        "apartment",
        "sale",
        "Miami",
        "Florida",
        25.765,
        -80.193,
        "1100 Brickell Bay Dr, Unit 3108",
        720000,
        2,
        2,
        1,
        1280,
        "apt-curved",
        ["swimming-pool", "gym", "concierge", "balcony", "security"],
        1,
    ),
    (
        "Las Olas Single-Family Home",
        "house",
        "sale",
        "Fort Lauderdale",
        "Florida",
        26.122,
        -80.137,
        "625 SE 9th St",
        1180000,
        4,
        3,
        2,
        2650,
        "house-palms",
        ["swimming-pool", "garage", "garden", "pet-friendly"],
        1,
    ),
    (
        "Ranch Bungalow in Arcadia",
        "house",
        "sale",
        "Phoenix",
        "Arizona",
        33.509,
        -112.03,
        "4732 E Calle Ventura",
        689000,
        3,
        2,
        2,
        1760,
        "house-modern-yard",
        ["garage", "garden", "air-conditioning", "pet-friendly"],
        1,
    ),
    (
        "Buildable Lot near Lake Norman",
        "land",
        "sale",
        "Charlotte",
        "North Carolina",
        35.212,
        -80.858,
        "Lot 18, Camden Rd",
        210000,
        0,
        0,
        0,
        21780,
        "land-field-tree",
        ["hoa"],
        1,
    ),
    (
        "Furnished Studio in South End",
        "apartment",
        "rent",
        "Charlotte",
        "North Carolina",
        35.2125,
        -80.859,
        "1520 S Tryon St, Unit 407",
        1750,
        1,
        1,
        1,
        560,
        "apt-tall-trees",
        ["furnished", "gym", "in-unit-laundry", "wifi"],
        1,
    ),
    (
        "Modern 2-Bed Apartment in Fremont",
        "apartment",
        "rent",
        "Seattle",
        "Washington",
        47.651,
        -122.35,
        "3601 Fremont Ave N, Unit 302",
        2950,
        2,
        2,
        1,
        980,
        "apt-pattern",
        ["in-unit-laundry", "pet-friendly", "ev-charging", "balcony"],
        0,
    ),
    (
        "Virginia-Highland Townhome for Rent",
        "terrace",
        "rent",
        "Atlanta",
        "Georgia",
        33.781,
        -84.353,
        "1022 Highland Ave NE",
        3400,
        3,
        3,
        2,
        1900,
        "row-houses",
        ["garage", "central-heating", "air-conditioning", "in-unit-laundry"],
        1,
    ),
    (
        "Cherry Creek Family Home for Rent",
        "house",
        "rent",
        "Denver",
        "Colorado",
        39.717,
        -104.953,
        "345 Steele St",
        4800,
        4,
        3,
        2,
        2700,
        "house-big-tree",
        ["garage", "garden", "central-heating", "pet-friendly"],
        0,
    ),
]

TYPE_WORDS = {
    "house": "house",
    "apartment": "apartment",
    "terrace": "townhouse",
    "duplex": "duplex",
    "land": "lot",
}


def describe(ptype, purpose, city, beds, baths, sqft, amenities):
    """A short, believable description built from the listing's facts."""
    word = TYPE_WORDS.get(ptype, "home")
    if ptype == "land":
        return (
            f"A {sqft:,} sq ft {word} in {city}, ready for your plans. Road access and utilities "
            "nearby. Ask the agent for survey and zoning documents."
        )
    first = f"{beds}-bedroom, {baths}-bathroom {word} in {city}"
    if sqft:
        first += f" with about {sqft:,} sq ft of living space"
    perks = ", ".join(a.replace("-", " ") for a in amenities[:3])
    extra = f" Highlights: {perks}." if perks else ""
    tail = (
        " Available now; viewings on request."
        if purpose == "rent"
        else " Book a viewing with the agent to see it in person."
    )
    return first + "." + extra + tail


# Names for every amenity the demo uses (created if missing, e.g. on a fresh test database).
AMENITY_NAMES = {
    "air-conditioning": "Air conditioning",
    "balcony": "Balcony / terrace",
    "central-heating": "Central heating",
    "concierge": "Doorman / concierge",
    "ev-charging": "EV charging",
    "fitted-kitchen": "Fitted kitchen",
    "furnished": "Furnished",
    "garage": "Garage",
    "garden": "Garden / yard",
    "gym": "Gym",
    "hoa": "HOA community",
    "in-unit-laundry": "In-unit laundry",
    "pet-friendly": "Pet-friendly",
    "security": "24-hour security",
    "swimming-pool": "Swimming pool",
    "wifi": "Internet / Wi-Fi",
}
