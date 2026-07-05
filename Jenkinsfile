pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
    }

    environment {
        AWS_ACCOUNT_ID      = '712416034180'
        AWS_REGION          = 'us-east-1'
        ECR_REPOSITORY      = 'wellspring-health-app'
        ECR_REGISTRY        = '712416034180.dkr.ecr.us-east-1.amazonaws.com'
        TARGET_INSTANCE_ID  = 'i-01cb2fb3d2f16fb18'
        TARGET_PUBLIC_IP    = '3.92.143.105'
        CONTAINER_NAME      = 'wellspring-health-app'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Prepare') {
            steps {
                script {
                    def commitSha = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${commitSha}"
                    env.IMAGE_URI = "${env.ECR_REGISTRY}/${env.ECR_REPOSITORY}:${env.IMAGE_TAG}"
                }

                echo "Building image: ${env.IMAGE_URI}"
            }
        }

        stage('Validate') {
            steps {
                sh '''
                    set -eu

                    for file in Dockerfile index.html app.js styles.css nginx.conf
                    do
                        test -s "$file"
                    done

                    grep -q 'app.js' index.html
                '''
            }
        }

        stage('Build Image') {
            steps {
                sh '''
                    set -eu
                    docker build --pull -t "$IMAGE_URI" .
                '''
            }
        }

        stage('Test Image') {
            steps {
                sh '''
                    set -eu

                    docker rm -f wellspring-ci-test 2>/dev/null || true

                    docker run -d \
                      --name wellspring-ci-test \
                      -p 127.0.0.1:18080:80 \
                      "$IMAGE_URI"

                    for attempt in $(seq 1 15)
                    do
                        if curl -fsS http://127.0.0.1:18080/health
                        then
                            exit 0
                        fi

                        sleep 2
                    done

                    docker logs wellspring-ci-test
                    exit 1
                '''
            }

            post {
                always {
                    sh 'docker rm -f wellspring-ci-test 2>/dev/null || true'
                }
            }
        }

        stage('Push to ECR') {
            steps {
                sh '''
                    set -eu

                    aws ecr get-login-password \
                      --region "$AWS_REGION" |
                      docker login \
                        --username AWS \
                        --password-stdin "$ECR_REGISTRY"

                    docker push "$IMAGE_URI"
                    docker logout "$ECR_REGISTRY" || true
                '''
            }
        }

        stage('Deploy to EC2') {
            steps {
                script {
                    writeFile file: 'ssm-parameters.json', text: """
{
  "commands": [
    "set -e",
    "aws ecr get-login-password --region ${env.AWS_REGION} | docker login --username AWS --password-stdin ${env.ECR_REGISTRY}",
    "docker pull ${env.IMAGE_URI}",
    "docker rm -f wellspring-candidate 2>/dev/null || true",
    "docker run -d --name wellspring-candidate -p 127.0.0.1:18080:80 ${env.IMAGE_URI}",
    "sleep 3",
    "curl -fsS http://127.0.0.1:18080/health",
    "docker rm -f wellspring-candidate",
    "docker rm -f ${env.CONTAINER_NAME} 2>/dev/null || true",
    "docker run -d --name ${env.CONTAINER_NAME} --restart unless-stopped -p 80:80 ${env.IMAGE_URI}",
    "sleep 3",
    "curl -fsS http://127.0.0.1/health"
  ]
}
"""
                }

                sh '''
                    set -eu

                    COMMAND_ID=$(aws ssm send-command \
                      --region "$AWS_REGION" \
                      --instance-ids "$TARGET_INSTANCE_ID" \
                      --document-name "AWS-RunShellScript" \
                      --comment "Deploy WellSpring build $BUILD_NUMBER" \
                      --timeout-seconds 300 \
                      --parameters file://ssm-parameters.json \
                      --query "Command.CommandId" \
                      --output text)

                    echo "SSM command: $COMMAND_ID"

                    if ! aws ssm wait command-executed \
                      --region "$AWS_REGION" \
                      --command-id "$COMMAND_ID" \
                      --instance-id "$TARGET_INSTANCE_ID"
                    then
                        aws ssm get-command-invocation \
                          --region "$AWS_REGION" \
                          --command-id "$COMMAND_ID" \
                          --instance-id "$TARGET_INSTANCE_ID" \
                          --output json || true

                        exit 1
                    fi

                    aws ssm get-command-invocation \
                      --region "$AWS_REGION" \
                      --command-id "$COMMAND_ID" \
                      --instance-id "$TARGET_INSTANCE_ID" \
                      --query '[Status,StandardOutputContent,StandardErrorContent]' \
                      --output text
                '''
            }
        }

        stage('External Health Check') {
            steps {
                sh '''
                    set -eu
                    curl -fsS "http://$TARGET_PUBLIC_IP/health"
                '''
            }
        }
    }

    post {
        success {
            echo "Successfully deployed ${env.IMAGE_URI}"
            echo "Application URL: http://${env.TARGET_PUBLIC_IP}"
        }

        failure {
            echo 'Pipeline failed. Review the failed stage and its console output.'
        }

        always {
            sh '''
                docker rm -f wellspring-ci-test 2>/dev/null || true
                docker image rm "$IMAGE_URI" 2>/dev/null || true
            '''
        }
    }
}
