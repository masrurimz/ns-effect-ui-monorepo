export interface KitUsage {
  /** Kit files no app, page or feature file reaches, such as "accordion". */
  readonly unusedParts: readonly string[];
  /** Block export name -> kit files it uses, through other block files too. */
  readonly partsOfBlock: Readonly<Record<string, readonly string[]>>;
  /** App, page or feature file -> block export names it imports. */
  readonly blocksOfFile: Readonly<Record<string, readonly string[]>>;
  /** App, page or feature file -> kit files it imports directly. */
  readonly partsOfFile: Readonly<Record<string, readonly string[]>>;
}
