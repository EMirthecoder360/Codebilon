const language = document.getElementById("language");
const output = document.getElementById("output");
const analysis = document.getElementById("analysis");
const analysisStatus = document.getElementById("analysisStatus");
const runButton = document.getElementById("runButton");
const suggestionsBox = document.getElementById("suggestions");

const editor = CodeMirror.fromTextArea(
    document.getElementById("codeEditor"),
    {
        mode: "python",
        theme: "material-darker",
        lineNumbers: true,
        indentUnit: 4,
        tabSize: 4,
        lineWrapping: true,
        extraKeys: {
            "Tab": "indentMore"
        }
    }
);

editor.setValue('print("Hello, Codebilon!")\nprint(10 + 20)');

const languageSettings = {
    python: { mode: "python", extension: "py", name: "Python" },
    cpp: { mode: "text/x-c++src", extension: "cpp", name: "C++" },
    csharp: { mode: "text/x-csharp", extension: "cs", name: "C#" }
};

const completions = [
    ["print", "output"],
    ["input", "user input"],
    ["range", "sequence"],
    ["len", "length"],
    ["int", "integer"],
    ["float", "decimal number"],
    ["str", "text"],
    ["list", "list"],
    ["if", "condition"],
    ["elif", "another condition"],
    ["else", "otherwise"],
    ["for", "loop"],
    ["while", "loop"],
    ["def", "function"],
    ["return", "return a value"],
    ["True", "boolean"],
    ["False", "boolean"],
    ["None", "no value"],
    ["break", "stop loop"],
    ["continue", "next loop iteration"],
    ["import", "load a module"],
    ["class", "create a class"]
];

let currentSuggestions = [];
let selectedSuggestion = 0;
let pyodide = null;
let pyodidePromise = null;

function setAnalysis(title, message, fix = "") {
    analysisStatus.textContent = title;
    analysis.replaceChildren();

    const heading = document.createElement("div");
    heading.className = "analysis-title";
    heading.textContent = title;
    analysis.appendChild(heading);

    const explanation = document.createElement("div");
    explanation.textContent = message;
    analysis.appendChild(explanation);

    if (fix) {
        const correction = document.createElement("div");
        correction.className = "analysis-fix";
        correction.textContent = "Possible correction: " + fix;
        analysis.appendChild(correction);
    }
}

function updateLanguage() {
    const setting = languageSettings[language.value];
    editor.setOption("mode", setting.mode);
    document.getElementById("fileExtension").textContent = setting.extension;
    document.getElementById("editorLanguage").textContent = setting.name;
    output.textContent = setting.name + " selected.";

    if (language.value === "python") {
        setAnalysis("Ready", "Run your Python code to check for errors.");
    } else {
        setAnalysis(
            "Editor mode",
            setting.name + " editing is available. Execution requires a separate secure runtime, which is not connected yet."
        );
    }
}

language.addEventListener("change", updateLanguage);

function hideSuggestions() {
    suggestionsBox.classList.add("hidden");
    currentSuggestions = [];
}

function acceptSuggestion(value = currentSuggestions[selectedSuggestion]?.[0]) {
    if (!value) return;

    const cursor = editor.getCursor();
    const line = editor.getLine(cursor.line);
    const before = line.slice(0, cursor.ch);
    const match = before.match(/[A-Za-z_][A-Za-z0-9_]*$/);

    if (!match) return;

    editor.replaceRange(
        value,
        { line: cursor.line, ch: cursor.ch - match[0].length },
        cursor
    );

    editor.focus();
    hideSuggestions();
}

function showSuggestions() {
    if (language.value !== "python") {
        hideSuggestions();
        return;
    }

    const cursor = editor.getCursor();
    const line = editor.getLine(cursor.line);
    const before = line.slice(0, cursor.ch);
    const match = before.match(/[A-Za-z_][A-Za-z0-9_]*$/);

    if (!match || match[0].length < 2) {
        hideSuggestions();
        return;
    }

    const prefix = match[0].toLowerCase();
    currentSuggestions = completions.filter(
        item => item[0].toLowerCase().startsWith(prefix) &&
                item[0].toLowerCase() !== prefix
    ).slice(0, 5);

    if (!currentSuggestions.length) {
        hideSuggestions();
        return;
    }

    selectedSuggestion = 0;
    suggestionsBox.replaceChildren();

    currentSuggestions.forEach((item, index) => {
        const button = document.createElement("button");
        button.className = "suggestion-item" + (index === 0 ? " selected" : "");
        button.type = "button";

        const name = document.createElement("span");
        name.textContent = item[0];

        const description = document.createElement("small");
        description.textContent = item[1];

        button.append(name, description);
        button.addEventListener("mousedown", event => {
            event.preventDefault();
            acceptSuggestion(item[0]);
        });

        suggestionsBox.appendChild(button);
    });

    suggestionsBox.classList.remove("hidden");
}

editor.on("inputRead", showSuggestions);
editor.on("cursorActivity", () => {
    if (!editor.hasFocus()) hideSuggestions();
});

editor.addKeyMap({
    Enter: function(cm) {
        if (!suggestionsBox.classList.contains("hidden") &&
            currentSuggestions.length) {
            acceptSuggestion();
            return;
        }
        return CodeMirror.Pass;
    },
    Escape: function() {
        hideSuggestions();
    }
});

document.getElementById("clearButton").addEventListener("click", () => {
    editor.setValue("");
    editor.focus();
    hideSuggestions();
    setAnalysis("Ready", "Write some code and run it to check for errors.");
});

document.getElementById("clearOutput").addEventListener("click", () => {
    output.textContent = "Output cleared.";
});

async function loadPython() {
    if (pyodide) return pyodide;

    if (!pyodidePromise) {
        pyodidePromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js";

            script.onload = async () => {
                try {
                    pyodide = await loadPyodide();
                    resolve(pyodide);
                } catch (error) {
                    reject(error);
                }
            };

            script.onerror = () => reject(
                new Error("Could not download the Python runtime. Check your internet connection.")
            );

            document.head.appendChild(script);
        });
    }

    return pyodidePromise;
}

function explainError(error) {
    const message = String(error);
    const lower = message.toLowerCase();

    if (lower.includes("syntaxerror")) {
        return [
            "Python found code that does not follow its syntax rules. Check brackets, quotation marks, colons, and spelling.",
            "Check that every opening bracket or quotation mark has a matching closing one."
        ];
    }

    if (lower.includes("indentationerror") || lower.includes("taberror")) {
        return [
            "The spacing at the beginning of one or more lines is inconsistent. Python uses indentation to group code.",
            "Use consistent four-space indentation inside the same block."
        ];
    }

    if (lower.includes("nameerror")) {
        return [
            "Your code tried to use a name that Python does not recognize. It may be misspelled or not defined yet.",
            "Check the spelling and make sure the variable or function is defined before using it."
        ];
    }

    if (lower.includes("typeerror")) {
        return [
            "An operation was used with a type of value it does not support.",
            "Check the types of the values you are combining or passing to the function."
        ];
    }

    if (lower.includes("indexerror")) {
        return [
            "Your code tried to access a list position that does not exist.",
            "Check the list length and remember that Python positions start at zero."
        ];
    }

    if (lower.includes("zerodivisionerror")) {
        return [
            "Your code tried to divide by zero.",
            "Check the denominator before performing the division."
        ];
    }

    if (lower.includes("modulenotfounderror") || lower.includes("importerror")) {
        return [
            "Python could not find the requested module in this browser runtime.",
            "Check the module name. Some packages need to be installed separately and may not work in the browser."
        ];
    }

    return [
        "Python reported an error. Read the message above to find the location and cause.",
        "Check the line mentioned in the error and review the values used there."
    ];
}

runButton.addEventListener("click", async () => {
    if (language.value !== "python") {
        output.textContent =
            "The " + languageSettings[language.value].name +
            " editor is ready, but its execution service is not connected yet.";
        setAnalysis("Runtime not connected", "This language needs a secure execution service.");
        return;
    }

    const code = editor.getValue();

    if (!code.trim()) {
        output.textContent = "Write some code before running it.";
        setAnalysis("No code", "The editor is empty.");
        return;
    }

    runButton.disabled = true;
    runButton.textContent = "Loading...";
    output.textContent = "Starting Python runtime...";
    setAnalysis("Checking", "Preparing your code...");

    try {
        const runtime = await loadPython();
        const lines = [];

        runtime.setStdout({
            batched: text => lines.push(text)
        });

        runtime.setStderr({
            batched: text => lines.push(text)
        });

        output.textContent = "Running Python...";
        await runtime.runPythonAsync(code);

        output.textContent = lines.length
            ? lines.join("\n")
            : "Program finished with no output.";

        setAnalysis("No errors detected", "Your program finished successfully.");
    } catch (error) {
        output.textContent = "EXECUTION ERROR\n\n" + String(error);

        const [message, fix] = explainError(error);
        setAnalysis("Error detected", message, fix);
    } finally {
        runButton.disabled = false;
        runButton.textContent = "▶ Run";
    }
});

updateLanguage();
