import * as Schema from "effect/Schema";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const MAX_FILE_NAME_LENGTH = 120;

export const MAX_MIME_TYPE_LENGTH = 127;

export const MAX_UPLOAD_BASE64_LENGTH = 4 * Math.ceil(MAX_FILE_BYTES / 3);

export const MAX_REQUEST_BODY_BYTES = 8 * 1024 * 1024;

export const FileNameSchema = Schema.String.pipe(
  Schema.check(Schema.isMinLength(1)),
  Schema.check(Schema.isMaxLength(MAX_FILE_NAME_LENGTH)),
  // oxlint-disable-next-line eslint/no-control-regex -- file names must refuse control characters
  Schema.check(Schema.isPattern(/^[^/\\\u0000-\u001F\u007F]+$/u))
);

export const MimeTypeSchema = Schema.String.pipe(
  Schema.check(Schema.isMinLength(3)),
  Schema.check(Schema.isMaxLength(MAX_MIME_TYPE_LENGTH)),
  Schema.check(
    Schema.isPattern(/^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/u)
  )
);

export const FileSchema = Schema.Struct({
  id: Schema.String,
  mime: MimeTypeSchema,
  name: FileNameSchema,
  orgId: Schema.String,
  ownerId: Schema.String,
  size: Schema.Int,
});

export type FileRecord = typeof FileSchema.Type;

export const FileSummarySchema = Schema.Struct({
  canDelete: Schema.Boolean,
  createdAt: Schema.DateTimeUtc,
  id: Schema.String,
  mime: MimeTypeSchema,
  name: FileNameSchema,
  ownerId: Schema.String,
  size: Schema.Int,
});

export type FileSummary = typeof FileSummarySchema.Type;

export const FilesListSchema = Schema.Struct({
  canUpload: Schema.Boolean,
  files: Schema.Array(FileSummarySchema),
});

export type FilesList = typeof FilesListSchema.Type;

const EncodedFileBytesSchema = Schema.String.pipe(
  Schema.check(Schema.isMaxLength(MAX_UPLOAD_BASE64_LENGTH))
);

export const UploadFileSchema = Schema.Struct({
  bytes: EncodedFileBytesSchema.pipe(
    Schema.decodeTo(Schema.Uint8ArrayFromBase64)
  ),
  mime: MimeTypeSchema,
  name: FileNameSchema,
  projectId: Schema.String,
});

export type UploadFile = typeof UploadFileSchema.Type;

export const DownloadFileSchema = Schema.Struct({
  bytes: Schema.Uint8ArrayFromBase64,
  mime: Schema.String,
  name: FileNameSchema,
});

export type DownloadFile = typeof DownloadFileSchema.Type;
