import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SegmentedControl from "./SegmentedControl";

const OPTIONS = [
  { value: "7D", label: "7D" },
  { value: "30D", label: "30D" },
  { value: "90D", label: "90D" },
] as const;

function setup(value: "7D" | "30D" | "90D" = "30D") {
  const onChange = vi.fn();
  render(
    <SegmentedControl
      options={OPTIONS as unknown as { value: string; label: string }[]}
      value={value}
      onChange={onChange}
      ariaLabel="Time range"
    />,
  );
  return { onChange };
}

describe("SegmentedControl", () => {
  it("renders a radiogroup with one radio per option and marks the selection", () => {
    setup("30D");
    const group = screen.getByRole("radiogroup", { name: "Time range" });
    expect(group).toBeInTheDocument();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(screen.getByRole("radio", { name: "30D" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("radio", { name: "7D" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("calls onChange with the option value when clicked", async () => {
    const user = userEvent.setup();
    const { onChange } = setup("30D");

    await user.click(screen.getByRole("radio", { name: "90D" }));
    expect(onChange).toHaveBeenCalledWith("90D");
  });

  it("activates an option from the keyboard (Enter / Space)", async () => {
    const user = userEvent.setup();
    const { onChange } = setup("30D");

    const seven = screen.getByRole("radio", { name: "7D" });
    seven.focus();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("7D");

    onChange.mockClear();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith("7D");
  });

  it("is one tab stop, on the selected option", () => {
    setup("30D");
    const tabbable = screen
      .getAllByRole("radio")
      .filter((r) => r.getAttribute("tabindex") === "0")
      .map((r) => r.textContent);
    expect(tabbable).toEqual(["30D"]);
  });

  it("moves and selects with the arrow keys, wrapping, and Home / End", async () => {
    const user = userEvent.setup();
    const { onChange } = setup("30D");
    const options = screen.getAllByRole("radio").map((r) => r.textContent);
    const at = (label: string) => options.indexOf(label);

    screen.getByRole("radio", { name: "30D" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith(options[at("30D") + 1]);
    await user.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith(options[at("30D") - 1]);
    await user.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith(options[options.length - 1]);
    await user.keyboard("{Home}");
    expect(onChange).toHaveBeenLastCalledWith(options[0]);
  });
});
