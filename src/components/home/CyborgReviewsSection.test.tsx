import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import CyborgReviewsSection from "./CyborgReviewsSection";
import { ALL_REVIEWS, FEATURED, FEATURED_IDS } from "./reviews";

beforeAll(() => {
  const returnFocus = new WeakMap<HTMLDialogElement, HTMLElement | null>();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      returnFocus.set(this, document.activeElement instanceof HTMLElement ? document.activeElement : null);
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
      returnFocus.get(this)?.focus();
    },
  });
});

describe("CyborgReviewsSection", () => {
  it("renders a compact fixed Google rating trigger without showing the review list", () => {
    render(<CyborgReviewsSection />);
    const trigger = screen.getByRole("button", { name: /Open Google reviews\. Rated 4\.9 out of 5 from 38 reviews/ });
    expect(trigger.parentElement?.parentElement).toHaveClass("fixed", "left-4");
    expect(trigger).toHaveClass("gap-1.5", "px-2.5");
    expect(trigger.querySelector("img")).toHaveClass("h-7", "w-7", "sm:h-10", "sm:w-10");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("keeps the badge visible at the top and after scrolling in either direction", () => {
    const originalScrollY = Object.getOwnPropertyDescriptor(window, "scrollY");
    render(<CyborgReviewsSection />);
    const trigger = screen.getByRole("button", { name: /Open Google reviews/ });
    const badge = trigger.parentElement?.parentElement;
    expect(badge).toHaveClass("fixed", "left-4");
    expect(badge).not.toHaveClass("invisible", "opacity-0");

    Object.defineProperty(window, "scrollY", { configurable: true, value: 450 });
    fireEvent.scroll(window);
    expect(badge).toHaveClass("fixed");
    expect(badge).not.toHaveClass("invisible", "opacity-0");

    Object.defineProperty(window, "scrollY", { configurable: true, value: 200 });
    fireEvent.scroll(window);
    expect(badge).toHaveClass("fixed");
    expect(badge).not.toHaveClass("invisible", "opacity-0");
    if (originalScrollY) Object.defineProperty(window, "scrollY", originalScrollY);
    else Reflect.deleteProperty(window, "scrollY");
  });

  it("clips the fifth star to 90% of its visible shape for the 4.9 rating", () => {
    render(<CyborgReviewsSection />);
    const trigger = screen.getByRole("button", { name: /Rated 4\.9 out of 5/ });
    const lastStarFill = trigger.querySelectorAll("span[style]").item(4);
    expect(lastStarFill).not.toBeNull();
    expect(Number.parseFloat(lastStarFill?.style.width ?? "0")).toBeCloseTo(82.8);
  });

  it("opens all 23 reviews in a native dialog", () => {
    render(<CyborgReviewsSection />);
    fireEvent.click(screen.getByRole("button", { name: /Open Google reviews/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(23);
  });

  it("closes on Escape and returns focus to the trigger", () => {
    render(<CyborgReviewsSection />);
    const trigger = screen.getByRole("button", { name: /Open Google reviews/ });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    fireEvent(dialog, new Event("cancel", { bubbles: false, cancelable: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("sets safe rel attributes on every external Google link", () => {
    render(<CyborgReviewsSection />);
    fireEvent.click(screen.getByRole("button", { name: /Open Google reviews/ }));
    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link).toHaveAttribute("target", "_blank");
    }
  });

  it("has a valid entry for every featured review id", () => {
    expect(FEATURED_IDS.every((id) => ALL_REVIEWS.some((review) => review.id === id))).toBe(true);
    expect(FEATURED.map((review) => review.id)).toEqual(FEATURED_IDS);
  });
});
