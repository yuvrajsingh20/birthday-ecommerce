self.__BUILD_MANIFEST = {
  "__rewrites": {
    "afterFiles": [],
    "beforeFiles": [
      {
        "source": "/",
        "destination": "/index.html"
      },
      {
        "source": "/birthday",
        "destination": "/index.html"
      },
      {
        "source": "/dev/:path*",
        "destination": "/api/not-found"
      }
    ],
    "fallback": []
  },
  "sortedPages": [
    "/_app",
    "/_error"
  ]
};self.__BUILD_MANIFEST_CB && self.__BUILD_MANIFEST_CB()