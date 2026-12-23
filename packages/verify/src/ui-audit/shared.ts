export const failures: string[] = [];

export const defectChecks: {
  readonly detail: string;
  readonly name: string;
  readonly pass: boolean;
}[] = [];

export const recordCheck = (
  name: string,
  pass: boolean,
  detail: string
): void => {
  defectChecks.push({ detail, name, pass });

  if (!pass) {
    failures.push(`check ${name}: ${detail}`);
  }

  console.log(`${pass ? "PASS" : "FAIL"} ${name} ${detail}`);
};
