import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { ReassignDialog } from "@/app/library/ReassignDialog";

describe("ReassignDialog", () => {
  it("calls onConfirm with selected target id", async () => {
    const onConfirm = vi.fn();
    render(
      <ReassignDialog
        open
        sourceName="Cooking"
        targets={[{ id: "a", name: "Food" }, { id: "b", name: "Misc" }]}
        onConfirm={onConfirm}
        onClose={() => {}}
      />
    );
    await userEvent.selectOptions(screen.getByRole("combobox"), "b");
    await userEvent.click(screen.getByRole("button", { name: /archive/i }));
    expect(onConfirm).toHaveBeenCalledWith("b");
  });

  it("disables archive when no targets exist", () => {
    render(
      <ReassignDialog open sourceName="Only" targets={[]} onConfirm={() => {}} onClose={() => {}} />
    );
    expect(screen.getByRole("button", { name: /archive/i })).toBeDisabled();
  });
});
