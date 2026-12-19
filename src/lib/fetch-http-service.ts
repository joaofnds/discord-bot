import { HttpService, RequestOptions } from "./http-service.ts";

export class FetchHttpService implements HttpService {
  get(url: string, options?: RequestOptions): Promise<Response> {
    return fetch(url, options);
  }

  post(url: string, options?: RequestOptions): Promise<Response> {
    return fetch(url, { ...options, method: "POST" });
  }

  put(url: string, options?: RequestOptions): Promise<Response> {
    return fetch(url, { ...options, method: "PUT" });
  }

  delete(url: string, options?: RequestOptions): Promise<Response> {
    return fetch(url, { ...options, method: "DELETE" });
  }
}
