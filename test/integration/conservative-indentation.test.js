const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Shell conservative indentation", () => {
  let editor;
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-shellscript");
    editor = await lumine.workspace.open("indentation.sh");
    editor.update({ autoIndent: true, tabLength: 2, softTabs: true });
  });
  afterEach(() => editor.destroy());
  async function start(source) {
    editor.setText(source);
    assert.equal(await editor.whenGrammarSettled(), true);
  }

  it("indents then and else bodies and aligns their closing fi", async () => {
    await start("if true; then\necho one\nelse\necho two\nfi");
    await editor.autoIndentBufferRows(0, 4);
    assert.equal(editor.getText(), "if true; then\n  echo one\nelse\n  echo two\nfi");
  });

  it("indents case patterns and their bodies separately", async () => {
    await start('case "$value" in\none)\necho one\n;;\ntwo)\necho two\n;;\nesac');
    await editor.autoIndentBufferRows(0, 7);
    assert.equal(
      editor.getText(),
      'case "$value" in\n  one)\n    echo one\n    ;;\n  two)\n    echo two\n    ;;\nesac',
    );
  });

  it("returns to the pattern indentation after each case terminator", async () => {
    for (const token of [";;", ";&", ";;&"]) {
      await start('case "$value" in\n  one)\n    echo one\n    ' + token + "\nesac");
      editor.setCursorBufferPosition([3, Infinity]);
      await editor.insertNewline();
      assert.equal(editor.lineTextForBufferRow(4), "  ");
    }
  });

  it("indents Enter in a function", async () => {
    await start("run() {\n}");
    editor.setCursorBufferPosition([0, Infinity]);
    await editor.insertNewline();
    assert.equal(editor.lineTextForBufferRow(1), "  ");
  });

  it("dedents a typed closing brace", async () => {
    await start("run() {\n  echo hi\n  ");
    editor.setCursorBufferPosition([2, Infinity]);
    await editor.insertText("}", { autoIndent: true, autoDecreaseIndent: true });
    await editor.whenGrammarSettled();
    assert.equal(editor.lineTextForBufferRow(2), "}");
  });

  it("does not add indentation after complete one-line constructs or a comment", async () => {
    for (const source of [
      "if true; then echo one; fi",
      'case "$value" in one) echo one ;; esac',
      "# then do ( {",
    ]) {
      await start(source);
      editor.setCursorBufferPosition([0, Infinity]);
      await editor.insertNewline();
      assert.equal(editor.lineTextForBufferRow(1), "");
    }
  });

  it("preserves heredoc and quoted text during reindent", async () => {
    for (const source of [
      "cat <<EOF\n      then { (\n  last\nEOF",
      'value="first\n      then { (\n  last"',
    ]) {
      await start(source);
      await editor.autoIndentBufferRows(0, editor.getLastBufferRow());
      assert.equal(editor.getText(), source);
    }
  });
});
