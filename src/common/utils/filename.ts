const FILE_NAME_REGEX =
  /^(?<dataset>[a-z0-9_-]+)_(?<year>20\d{2})(?:-(?<month>0[1-9]|1[0-2]))?\.(?<ext>csv|xlsx|xls)$/i;

export interface FilenameInfo {
  isValid: boolean;
  detectedPeriod: string | null;
}

export function parseDatasetFilename(filename: string): FilenameInfo {
  const match = FILE_NAME_REGEX.exec(filename);
  if (!match?.groups) {
    return {
      isValid: false,
      detectedPeriod: null,
    };
  }

  const year = match.groups.year;
  const month = match.groups.month;

  return {
    isValid: true,
    detectedPeriod: month ? `${year}-${month}` : year,
  };
}
