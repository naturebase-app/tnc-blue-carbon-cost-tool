export const getDownloadFileName = (
  contentDisposition: string | null,
): string => {
  const fileName = contentDisposition?.match(/filename="?([^";]+)"?/i)?.[1];

  return (
    fileName ??
    `blue-carbon-dataset-${new Date().toISOString().slice(0, 10)}.xlsm`
  );
};
