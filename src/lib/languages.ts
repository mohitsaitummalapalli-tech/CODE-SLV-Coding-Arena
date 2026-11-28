export type SupportedLanguage = "python" | "java" | "cpp";

export interface LanguageConfig {
  id: SupportedLanguage;
  label: string;
  monacoLanguage: "python" | "java" | "cpp";
  fileName: string;
  pistonLanguage: string;
  pistonVersion: string;
  defaultStarter: string;
}

export const DEFAULT_STARTER_PY = `import sys

def solve() -> None:
    data = sys.stdin.read().strip().split()
    # Write your solution here
    pass

if __name__ == "__main__":
    solve()
`;

export const DEFAULT_STARTER_JAVA = `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
    }
}
`;

export const DEFAULT_STARTER_CPP = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    return 0;
}
`;

export const LANGUAGE_CONFIGS: Record<SupportedLanguage, LanguageConfig> = {
  python: {
    id: "python",
    label: "Python",
    monacoLanguage: "python",
    fileName: "main.py",
    pistonLanguage: "python",
    pistonVersion: "*",
    defaultStarter: DEFAULT_STARTER_PY,
  },
  java: {
    id: "java",
    label: "Java",
    monacoLanguage: "java",
    fileName: "Main.java",
    pistonLanguage: "java",
    pistonVersion: "*",
    defaultStarter: DEFAULT_STARTER_JAVA,
  },
  cpp: {
    id: "cpp",
    label: "C++",
    monacoLanguage: "cpp",
    fileName: "main.cpp",
    pistonLanguage: "cpp",
    pistonVersion: "*",
    defaultStarter: DEFAULT_STARTER_CPP,
  },
};

export const SUPPORTED_LANGUAGES: LanguageConfig[] = [
  LANGUAGE_CONFIGS.python,
  LANGUAGE_CONFIGS.java,
  LANGUAGE_CONFIGS.cpp,
];

export function isSupportedLanguage(value: string): value is SupportedLanguage {
  return value === "python" || value === "java" || value === "cpp";
}
