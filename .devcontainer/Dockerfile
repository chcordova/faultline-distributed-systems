ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_ENV=development

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        git \
        git-lfs \
        gnupg \
        locales \
        openssh-client \
        sudo \
        unzip \
    && sed -i 's/# en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen \
    && locale-gen \
    && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
        | gpg --dearmor -o /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
        > /etc/apt/sources.list.d/github-cli.list \
    && curl -fsSL https://packages.adoptium.net/artifactory/api/gpg/key/public \
        | gpg --dearmor -o /usr/share/keyrings/adoptium-archive-keyring.gpg \
    && chmod go+r /usr/share/keyrings/adoptium-archive-keyring.gpg \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/adoptium-archive-keyring.gpg] https://packages.adoptium.net/artifactory/deb $(. /etc/os-release && echo \"$VERSION_CODENAME\") main" \
        > /etc/apt/sources.list.d/adoptium.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends gh temurin-25-jre \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g firebase-tools \
    && npm cache clean --force

ENV LANG=en_US.UTF-8
ENV LC_ALL=en_US.UTF-8

RUN echo "node ALL=(root) NOPASSWD:ALL" > /etc/sudoers.d/node \
    && chmod 0440 /etc/sudoers.d/node \
    && mkdir -p /workspace/node_modules /home/node/.gemini /home/node/.local/bin \
    && chown -R node:node /workspace /home/node/.gemini /home/node/.local

WORKDIR /workspace
USER node

RUN curl -fsSL https://antigravity.google/cli/install.sh | bash
ENV PATH="/home/node/.local/bin:${PATH}"
