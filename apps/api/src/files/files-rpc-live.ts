import { FilesRpc } from "@ns-effect-ui/contracts";
import { Effect } from "effect";

import { subjectRunner } from "../access/request-services.ts";
import {
  deleteHandler,
  downloadHandler,
  listHandler,
  uploadHandler,
} from "./handlers.ts";

export const filesRpcLive = FilesRpc.toLayer(
  Effect.gen(function* buildFilesRpc() {
    const withSubject = yield* subjectRunner;

    return {
      "files.delete": (payload) => withSubject(deleteHandler(payload.id)),
      "files.download": (payload) => withSubject(downloadHandler(payload.id)),
      "files.list": (payload) => withSubject(listHandler(payload)),
      "files.upload": (payload) => withSubject(uploadHandler(payload)),
    };
  })
);
