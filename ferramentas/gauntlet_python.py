#!/usr/bin/env python3
"""
gauntlet_python.py — Coletor de métricas AST de arquivos Python para o gauntlet.mjs.

Não aplica limites: só MEDE. Os limites, rótulos, anéis e o baseline ficam no gauntlet.mjs
(um fato, um lugar). Usa apenas a biblioteca padrão, para valer em qualquer projeto.

Entrada (stdin, JSON UTF-8): {"files": ["<caminho>", ...]}
Saída (stdout, JSON ASCII), um objeto por arquivo:
  {"file", "fileLines", "parseError",
   "functions": [{"name", "line", "lines", "complexity", "nesting", "params"}],
   "blocks":    [{"name", "line", "nesting"}],          # corpo do módulo e de classes
   "naming":    [{"subject", "line", "detail"}],
   "imports":   [{"module", "level", "line"}]}

Métricas:
  lines       do `def` até a última linha do corpo
  complexity  McCabe: 1 + decisões (if/elif, for, while, except, ternário, cada `for`/`if`
              de comprehension, cada operando extra de and/or, cada `case` de match)
  nesting     níveis de bloco (if/for/while/with/try/match); `elif` não abre nível novo
  params      declarados, sem self/cls; *args e **kwargs contam 1 cada
  naming      PEP 8: funções e parâmetros snake_case; classes PascalCase;
              nomes globais snake_case ou UPPER_SNAKE_CASE; `_` é aceito
"""

import ast
import json
import re
import sys
import tokenize
import warnings

FUNCTION_NODES = (ast.FunctionDef, ast.AsyncFunctionDef)
SCOPE_NODES = FUNCTION_NODES + (ast.ClassDef,)

BRANCH_NODES = tuple(
    node for node in (
        ast.If, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler, ast.IfExp,
        getattr(ast, "match_case", None),
    ) if node is not None
)
NESTING_NODES = tuple(
    node for node in (
        ast.If, ast.For, ast.AsyncFor, ast.While, ast.With, ast.AsyncWith, ast.Try,
        getattr(ast, "TryStar", None), getattr(ast, "Match", None),
    ) if node is not None
)

SNAKE_CASE_RE = re.compile(r"^_{0,2}[a-z][a-z0-9_]*$")
DUNDER_RE = re.compile(r"^__[a-z][a-z0-9_]*__$")
PASCAL_CASE_RE = re.compile(r"^_?[A-Z][A-Za-z0-9]*$")
UPPER_SNAKE_CASE_RE = re.compile(r"^_?[A-Z][A-Z0-9_]*$")
IMPLICIT_FIRST_PARAMS = ("self", "cls")
NOQA_NOME_EXIGIDO = "noqa: N802"


def read_source(path):
    """Lê o arquivo respeitando o cookie de encoding; cai para latin-1 se não for UTF-8."""
    try:
        with tokenize.open(path) as handle:
            return handle.read()
    except (UnicodeDecodeError, SyntaxError):
        with open(path, encoding="latin-1") as handle:
            return handle.read()


def count_decisions(node):
    """Quantos caminhos independentes extras o próprio nó acrescenta (McCabe)."""
    if isinstance(node, ast.BoolOp):
        return len(node.values) - 1
    if isinstance(node, ast.comprehension):
        return 1 + len(node.ifs)
    return 1 if isinstance(node, BRANCH_NODES) else 0


def is_elif(parent, child):
    """`elif` aparece no AST como um If sozinho dentro do orelse do If anterior."""
    return (
        isinstance(parent, ast.If) and isinstance(child, ast.If)
        and len(parent.orelse) == 1 and parent.orelse[0] is child
    )


def node_metrics(node, depth=0):
    """(decisões, aninhamento máximo) do nó, sem entrar em defs/classes aninhadas."""
    inner_depth = depth + 1 if isinstance(node, NESTING_NODES) else depth
    decisions = count_decisions(node)
    max_depth = inner_depth
    for child in ast.iter_child_nodes(node):
        if isinstance(child, SCOPE_NODES):
            continue
        child_base = depth if is_elif(node, child) else inner_depth
        child_decisions, child_depth = node_metrics(child, child_base)
        decisions += child_decisions
        max_depth = max(max_depth, child_depth)
    return decisions, max_depth


def body_metrics(scope):
    """(decisões, aninhamento máximo) do corpo de um módulo, classe ou função."""
    decisions, max_depth = 0, 0
    for statement in scope.body:
        if isinstance(statement, SCOPE_NODES):
            continue
        statement_decisions, statement_depth = node_metrics(statement)
        decisions += statement_decisions
        max_depth = max(max_depth, statement_depth)
    return decisions, max_depth


def declared_params(function):
    """Nomes de parâmetros declarados, sem self/cls."""
    arguments = function.args
    names = [arg.arg for arg in arguments.posonlyargs + arguments.args]
    if names and names[0] in IMPLICIT_FIRST_PARAMS:
        names = names[1:]
    names += [arg.arg for arg in arguments.kwonlyargs]
    names += [arg.arg for arg in (arguments.vararg, arguments.kwarg) if arg is not None]
    return names


def is_snake_case(name):
    return name == "_" or bool(SNAKE_CASE_RE.match(name) or DUNDER_RE.match(name))


def iter_scopes(node, prefix=""):
    """Gera (tipo, nome qualificado, nó) de toda função e classe, em qualquer profundidade."""
    for child in ast.iter_child_nodes(node):
        if isinstance(child, SCOPE_NODES):
            name = prefix + child.name
            yield ("class" if isinstance(child, ast.ClassDef) else "function"), name, child
            yield from iter_scopes(child, name + ".")
        else:
            yield from iter_scopes(child, prefix)


class FileMetrics:
    """Acumula as métricas de um arquivo no formato lido pelo gauntlet.mjs."""

    def __init__(self, path, source):
        self.lines = source.split("\n")
        self.data = {
            "file": path, "fileLines": len(self.lines), "parseError": None,
            "functions": [], "blocks": [], "naming": [], "imports": [],
        }

    def name_required_externally(self, line):
        """`# noqa: N802` (pep8-naming) marca nome imposto por API externa, ex.: do_GET do http.server."""
        return 0 < line <= len(self.lines) and NOQA_NOME_EXIGIDO in self.lines[line - 1]

    def name_issue(self, subject, line, detail):
        self.data["naming"].append({"subject": subject, "line": line, "detail": detail})

    def add_function(self, name, function):
        decisions, nesting = body_metrics(function)
        params = declared_params(function)
        self.data["functions"].append({
            "name": name, "line": function.lineno,
            "lines": function.end_lineno - function.lineno + 1,
            "complexity": 1 + decisions, "nesting": nesting, "params": len(params),
        })
        if not is_snake_case(function.name) and not self.name_required_externally(function.lineno):
            self.name_issue(f"função '{name}'", function.lineno, "não está em snake_case")
        for param in params:
            if not is_snake_case(param):
                self.name_issue(f"parâmetro '{param}' de '{name}'", function.lineno, "não está em snake_case")

    def add_class(self, name, class_node):
        _, nesting = body_metrics(class_node)
        self.data["blocks"].append({"name": f"classe '{name}'", "line": class_node.lineno, "nesting": nesting})
        if not PASCAL_CASE_RE.match(class_node.name):
            self.name_issue(f"classe '{name}'", class_node.lineno, "não está em PascalCase")


def module_assigned_names(tree):
    """Nomes atribuídos diretamente no nível do módulo (constantes e globais)."""
    for statement in tree.body:
        targets = []
        if isinstance(statement, ast.Assign):
            targets = statement.targets
        elif isinstance(statement, (ast.AnnAssign, ast.AugAssign)):
            targets = [statement.target]
        for target in targets:
            yield from (node for node in ast.walk(target) if isinstance(node, ast.Name))


def collect_imports(tree):
    """Imports absolutos e relativos, com o nível de pontos de `from ... import`."""
    imports = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imports += [{"module": alias.name, "level": 0, "line": node.lineno} for alias in node.names]
        elif isinstance(node, ast.ImportFrom) and node.module:
            imports.append({"module": node.module, "level": node.level, "line": node.lineno})
        elif isinstance(node, ast.ImportFrom):
            imports += [{"module": alias.name, "level": node.level, "line": node.lineno} for alias in node.names]
    return imports


def collect_module(metrics, tree):
    _, nesting = body_metrics(tree)
    metrics.data["blocks"].append({"name": "nível do módulo", "line": None, "nesting": nesting})
    for name_node in module_assigned_names(tree):
        name = name_node.id
        if not (is_snake_case(name) or UPPER_SNAKE_CASE_RE.match(name)):
            metrics.name_issue(f"nome global '{name}'", name_node.lineno, "não está em snake_case nem UPPER_SNAKE_CASE")
    metrics.data["imports"] = collect_imports(tree)


def analyze_file(path):
    source = read_source(path)
    metrics = FileMetrics(path, source)
    try:
        tree = ast.parse(source, filename=path)
    except SyntaxError as error:
        metrics.data["parseError"] = f"{error.msg} (linha {error.lineno})"
        return metrics.data
    collect_module(metrics, tree)
    for kind, name, node in iter_scopes(tree):
        if kind == "function":
            metrics.add_function(name, node)
        else:
            metrics.add_class(name, node)
    return metrics.data


def main():
    warnings.filterwarnings("ignore")  # SyntaxWarning de escapes inválidos não é um portão
    request = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    sys.stdout.write(json.dumps([analyze_file(path) for path in request["files"]]))


if __name__ == "__main__":
    main()
