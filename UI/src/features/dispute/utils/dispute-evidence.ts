export type DisputeAttachment = {
  file: File
  description?: string
  redaction?: { file: File; protectedPhone: string }
}

export function disputeEvidenceFile(
  { file, redaction }: DisputeAttachment,
  protectedPhone: string
) {
  if (file.type === "application/pdf") return file
  return redaction?.protectedPhone === protectedPhone ? redaction.file : null
}

export function disputeUploadFiles(
  attachments: DisputeAttachment[],
  protectedPhone: string
) {
  const files: File[] = []
  for (const attachment of attachments) {
    const file = disputeEvidenceFile(attachment, protectedPhone)
    if (!file) return null
    files.push(file)
  }
  return files
}
