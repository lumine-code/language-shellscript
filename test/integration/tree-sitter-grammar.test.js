const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const highlightsPath = path.join(__dirname, "../..", "grammars", "bash-highlights.scm");

describe("WASM Tree-sitter Shell Script grammar", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-shellscript");
  });

  async function highlightCaptures(editor, options) {
    const capturesQuery = await editor.getGrammar().getQuery("highlightsQuery");
    const queryRoot = editor.getSyntaxNodeAtBufferPosition([0, 0], (node) => !node.parent);
    return capturesQuery.captures(queryRoot, options);
  }

  it("passes grammar tests", async () => {
    await runGrammarTests(path.join(__dirname, "../../spec/fixtures", "sample.sh"), /#/);
  });

  it("roots unbounded-container captures on leaf nodes", () => {
    const query = fs.readFileSync(highlightsPath, "utf8");

    assert.ok(!query.includes("(array\n  (word)"));
    assert.ok(!query.includes('(list\n  ["&&" "||"]'));
    assert.ok(!query.includes('(pipeline "|"'));
    assert.ok(!query.includes("(string\n  (command_substitution)"));
    assert.doesNotMatch(query, /\((?:compound_statement|test_command)\s*\n\s*"/);
    for (const type of ["array", "list", "pipeline", "compound_statement", "test_command"]) {
      assert.ok(query.includes(`(#is? test.childOfType ${type})`));
    }
  });

  it("distinguishes both delimiters of an empty string", async () => {
    const editor = await lumine.workspace.open("empty-string.sh");
    editor.setText('value=""');
    await editor.languageMode.ready;

    const opening = editor.scopeDescriptorForBufferPosition([0, 6]).getScopesArray();
    const closing = editor.scopeDescriptorForBufferPosition([0, 7]).getScopesArray();
    assert.ok(opening.includes("punctuation.definition.string.begin.shell"));
    assert.ok(!opening.includes("punctuation.definition.string.end.shell"));
    assert.ok(closing.includes("punctuation.definition.string.end.shell"));
    assert.ok(!closing.includes("punctuation.definition.string.begin.shell"));
  });

  it("keeps leaf-rooted captures viewport-local and bounded", async () => {
    const editor = await lumine.workspace.open("capture-budget.sh");
    editor.setText(
      Array.from(
        { length: 1000 },
        (_, index) =>
          `values_${index}=(one two); if [[ -n "x" ]] && true; then (( count += 1 )); fi # generated`,
      ).join("\r\n"),
    );
    await editor.languageMode.ready;
    assert.ok((await highlightCaptures(editor)).length <= 33000);
    assert.ok(
      (
        await highlightCaptures(editor, {
          startPosition: new Point(400, 0),
          endPosition: new Point(406, 0),
        })
      ).length <= 200,
    );

    editor.setText(["values=(", ...Array(6000).fill("middle"), ")"].join("\r\n"));
    await editor.languageMode.atTransactionEnd();
    const middleCaptures = await highlightCaptures(editor, {
      startPosition: new Point(3000, 0),
      endPosition: new Point(3006, 0),
    });
    assert.equal(
      middleCaptures.some(
        ({ name, node }) => name === "string.unquoted.shell" && node.startPosition.row === 3000,
      ),
      true,
    );
    assert.ok(middleCaptures.length <= 100);

    editor.setText(
      Array.from(
        { length: 6000 },
        (_, index) => `printf value_${index}${index < 5999 ? " |" : ""}`,
      ).join("\r\n"),
    );
    await editor.languageMode.atTransactionEnd();
    const pipelineColumn = editor.lineTextForBufferRow(3000).indexOf("|");
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([3000, pipelineColumn])
        .getScopesArray()
        .includes("keyword.operator.pipe.shell"),
    );
    const pipelineCaptures = await highlightCaptures(editor, {
      startPosition: new Point(3000, 0),
      endPosition: new Point(3006, 0),
    });
    assert.equal(
      pipelineCaptures.some(
        ({ name, node }) =>
          name === "keyword.operator.pipe.shell" && node.startPosition.row === 3000,
      ),
      true,
    );
    assert.equal(
      pipelineCaptures.every(
        ({ node }) => node.startPosition.row >= 3000 && node.startPosition.row < 3006,
      ),
      true,
    );
    assert.ok(pipelineCaptures.length <= 100);

    editor.setText(
      [
        'value="',
        ...Array.from({ length: 6000 }, (_, index) => `  $(printf value_${index})`),
        '"',
      ].join("\r\n"),
    );
    await editor.languageMode.atTransactionEnd();
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([3000, 2])
        .getScopesArray()
        .includes("meta.embedded.line.subshell.shell"),
    );
    const substitutionCaptures = (
      await highlightCaptures(editor, {
        startPosition: new Point(3000, 0),
        endPosition: new Point(3006, 0),
      })
    ).filter(({ name }) => name === "meta.embedded.line.subshell.shell");
    assert.equal(substitutionCaptures.length, 6);
    assert.equal(
      substitutionCaptures.every(
        ({ node }) => node.startPosition.row >= 3000 && node.startPosition.row < 3006,
      ),
      true,
    );
  });
});
