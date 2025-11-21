export async function getVideoAspectRatio(filePath: string) {
  let output = "";
  let errors = "";
  let orientation: "landscape" | "portrait" | "other" = "other";

  const proc = Bun.spawn([
    "ffprobe",
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "json",
    filePath,
  ]);

  output = await proc.stdout.text();

  if (proc.stderr) {
    errors = await proc.stderr.text();
  }

  if ((await proc.exited) !== 0) {
    throw new Error(`This process has failed: ${errors}`);
  }

  const { width, height } = JSON.parse(output).streams[0];

  if (Math.floor((width * 16) / height) === 9) {
    orientation = "portrait";
  } else if (Math.floor((width * 9) / height) === 16) {
    orientation = "landscape";
  }

  return orientation;
}

export async function processVideoForFastStart(inputFilePath: string) {
  const [splitFileName, splitFilePath] = inputFilePath.split(".");
  const processedFilePath = `${splitFileName}.processed.${splitFilePath}`;

  let errors = "";

  const proc = Bun.spawn([
    "ffmpeg",
    "-i",
    inputFilePath,
    "-movflags",
    "faststart",
    "-map_metadata",
    "0",
    "-codec",
    "copy",
    "-f",
    "mp4",
    processedFilePath,
  ]);

  if (proc.stderr) {
    errors = await proc.stderr.text();
  }

  if ((await proc.exited) !== 0) {
    throw new Error(`This process has failed: ${errors}`);
  }

  return processedFilePath;
}
