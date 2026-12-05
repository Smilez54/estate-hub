import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import AgentCard, { initials, ratingText, specialityText } from "./AgentCard";

const agent = {
  id: 3,
  name: "Sarah Mitchell",
  photo: null,
  phone: "+15125550100",
  email: "sarah@example.com",
  agency_name: "Lone Star Homes",
  is_featured: true,
  average_rating: 4.5,
  review_count: 2,
  listing_count: 3,
  sale_count: 2,
  rent_count: 1,
  areas: ["Austin, Texas", "Round Rock, Texas"],
};

function renderCard(overrides = {}) {
  return render(
    <MemoryRouter>
      <AgentCard agent={{ ...agent, ...overrides }} />
    </MemoryRouter>,
  );
}

describe("AgentCard", () => {
  it("shows the agent's details, rating and contact links", () => {
    renderCard();
    expect(screen.getByRole("link", { name: "Sarah Mitchell" })).toHaveAttribute("href", "/agents/3");
    expect(screen.getByText("Lone Star Homes")).toBeInTheDocument();
    expect(screen.getByText("4.5 · 2 reviews")).toBeInTheDocument();
    expect(screen.getByText("2 for sale · 1 for rent")).toBeInTheDocument();
    expect(screen.getByText("Austin, Texas · Round Rock, Texas")).toBeInTheDocument();
    expect(screen.getByText("Featured")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /call sarah/i })).toHaveAttribute("href", "tel:+15125550100");
    expect(screen.getByRole("link", { name: /email sarah/i })).toHaveAttribute("href", "mailto:sarah@example.com");
  });

  it("handles agents without an agency, reviews or listings", () => {
    renderCard({ agency_name: "", review_count: 0, average_rating: null, sale_count: 0, rent_count: 0, areas: [], is_featured: false });
    expect(screen.getByText("Independent agent")).toBeInTheDocument();
    expect(screen.getByText("No reviews yet")).toBeInTheDocument();
    expect(screen.getByText("No active listings")).toBeInTheDocument();
    expect(screen.queryByText("Areas")).not.toBeInTheDocument();
    expect(screen.queryByText("Featured")).not.toBeInTheDocument();
  });
});

describe("helpers", () => {
  it("formats initials, ratings and specialities", () => {
    expect(initials("sarah jane mitchell")).toBe("SJ");
    expect(ratingText({ review_count: 1, average_rating: 5 })).toBe("5 · 1 review");
    expect(specialityText({ sale_count: 0, rent_count: 4 })).toBe("4 for rent");
  });
});
