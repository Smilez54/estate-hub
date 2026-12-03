import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../auth";
import ListingCard from "./ListingCard";

const listing = {
  id: 7,
  title: "3-Bedroom Terrace",
  property_type: "terrace",
  city: "Ikeja",
  state: "Lagos",
  price: "72000000.00",
  bedrooms: 3,
  bathrooms: 3,
  sqft: null,
  main_photo: null,
  realtor_name: "Tunde Bello",
};

function renderCard(overrides = {}) {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ListingCard listing={{ ...listing, ...overrides }} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("ListingCard", () => {
  it("shows the title linking to the detail page", () => {
    renderCard();
    expect(screen.getByRole("link", { name: listing.title })).toHaveAttribute(
      "href",
      "/listings/7",
    );
  });

  it("shows beds and baths for buildings", () => {
    renderCard();
    expect(screen.getByText("3 bed")).toBeInTheDocument();
  });

  it("hides beds and baths for land", () => {
    renderCard({ property_type: "land", bedrooms: 0, bathrooms: 0 });
    expect(screen.queryByText(/bed$/)).not.toBeInTheDocument();
  });

  it("adds /yr to rental prices and labels them", () => {
    renderCard({ purpose: "rent", price: "2500000" });
    expect(screen.getByText(/2,500,000\/yr/)).toBeInTheDocument();
    expect(screen.getByText("For rent")).toBeInTheDocument();
  });

  it("has a save button", () => {
    renderCard();
    expect(screen.getByRole("button", { name: "Save this home" })).toBeInTheDocument();
  });

  it("shows a placeholder when there is no photo", () => {
    renderCard();
    expect(screen.getByText("No photo yet")).toBeInTheDocument();
  });
});
