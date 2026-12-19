import { HttpService, RequestOptions } from "../src/lib/http-service.ts";

export interface RecordedRequest {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly url: string;
  readonly options?: RequestOptions;
}

type Outcome =
  | { readonly kind: "response"; readonly value: Response }
  | { readonly kind: "error"; readonly value: unknown };

export class FakeHttpService implements HttpService {
  readonly requests: RecordedRequest[] = [];
  private outcomes: Outcome[] = [];

  respondWith(response: Response): void {
    this.outcomes.push({ kind: "response", value: response });
  }

  failWith(error: unknown): void {
    this.outcomes.push({ kind: "error", value: error });
  }

  reset(): void {
    this.requests.length = 0;
    this.outcomes = [];
  }

  get(url: string, options?: RequestOptions): Promise<Response> {
    return this.record("GET", url, options);
  }

  post(url: string, options?: RequestOptions): Promise<Response> {
    return this.record("POST", url, options);
  }

  put(url: string, options?: RequestOptions): Promise<Response> {
    return this.record("PUT", url, options);
  }

  delete(url: string, options?: RequestOptions): Promise<Response> {
    return this.record("DELETE", url, options);
  }

  private record(
    method: RecordedRequest["method"],
    url: string,
    options?: RequestOptions,
  ): Promise<Response> {
    this.requests.push({ method, url, options });

    const next = this.outcomes.shift();
    if (!next) {
      return Promise.reject(
        new Error(`No fake HTTP outcome configured for ${method} ${url}`),
      );
    }

    if (next.kind === "error") {
      return Promise.reject(next.value);
    }

    return Promise.resolve(next.value);
  }
}
