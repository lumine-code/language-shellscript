const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("shellscript editing settings", () => {
  let editor;
  beforeEach(async () => {
    editor = null;
    await lumine.packages.activatePackage("language-shellscript");
  });
  afterEach(() => editor?.destroy());
  async function start(scope, text = "value") {
    editor ??= await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName(scope));
    editor.setText(text);
    assert.equal(await editor.whenGrammarSettled(), true);
    editor.update({ autoIndent: false });
  }
  it("selects supported shell interpreters with no final newline and env -S", () => {
    for (const shell of ["sh", "bash", "ksh", "zsh"])
      for (const text of [
        "#!/bin/" + shell,
        "#!/usr/bin/env " + shell,
        "#!/usr/bin/env -S " + shell + " -eu",
        "#!/bin/" + shell + "\r\n",
      ])
        assert.equal(lumine.grammars.selectGrammar("script", text).scopeName, "source.shell");
    for (const shell of ["sh.exe", "bash.exe", "zsh.exe"])
      for (const text of [
        "#!/usr/bin/" + shell,
        "#!/usr/bin/env " + shell,
        "#!/usr/bin/env.exe -S " + shell + " -eu",
      ])
        assert.equal(lumine.grammars.selectGrammar("script", text).scopeName, "source.shell");
    for (const text of [
      "#!/usr/bin/env fish",
      "#!/bin/csh",
      "#!/usr/bin/env nu",
      "#!/usr/bin/env bashful",
      "#!/usr/bin/bash.exe-wrapper",
      "#!/usr/bin/env.exe -S python -c sh.exe",
      "#!/usr/bin/python -c sh",
    ])
      assert.notEqual(lumine.grammars.selectGrammar("script", text).scopeName, "source.shell");
  });
  it("keeps supported modelines in the supplied second prefix row", () => {
    for (const shell of ["sh", "bash", "ksh", "zsh"])
      assert.equal(
        lumine.grammars.selectGrammar("modeline", "# Header\n# vim: set ft=" + shell + ":")
          .scopeName,
        "source.shell",
      );
    assert.notEqual(
      lumine.grammars.selectGrammar("modeline", "# Header\n# More\n# vim: set ft=bash:").scopeName,
      "source.shell",
    );
    for (const name of ["shorthand", "bashful", "kshader", "zshader", "zsh-extra"])
      assert.notEqual(
        lumine.grammars.selectGrammar("modeline", "# vim: set ft=" + name + ":").scopeName,
        "source.shell",
        name,
      );
  });
  it("keeps the line comment syntax for scripts selected by their shebang", async () => {
    await start("source.shell", "printf value");
    await editor.toggleLineCommentsForBufferRows(0, 0);
    assert.equal(editor.getText(), "# printf value");
    await editor.toggleLineCommentsForBufferRows(0, 0);
    assert.equal(editor.getText(), "printf value");
  });
});
