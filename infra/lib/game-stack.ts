// One stage of the game (dev or prod): the website, the WebSocket API, the
// game server Lambda and the rooms table. Everything is serverless, so an idle
// stage costs close to nothing and a busy one scales without any change.
//
//   browser ──HTTPS──▶ CloudFront ──▶ S3 (the built client + config.json)
//      └────WebSocket──▶ API Gateway ──▶ Lambda (Rust) ──▶ DynamoDB
//                             ▲               │
//                             └─ PostToConnection (replies to each player)
import * as path from "node:path";
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import { WebSocketLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import * as sns from "aws-cdk-lib/aws-sns";
import * as subs from "aws-cdk-lib/aws-sns-subscriptions";

export interface GameStackProps extends StackProps {
  stage: "dev" | "prod";
  /** The repository root, where the built Lambda and client are. */
  root: string;
  /** Where players' suggestions go (LaGrande-harness). Without it the game has no suggestion box. */
  feedbackUrl?: string;
  /** Where alarms are emailed. No email, no alarms. */
  alertEmail?: string;
}

export class GameStack extends Stack {
  constructor(scope: Construct, id: string, props: GameStackProps) {
    super(scope, id, props);
    const { stage, root } = props;
    const dev = stage === "dev";

    // ---------- Rooms: one DynamoDB table, pay per request ----------
    // Rooms and connections are short-lived (TTL deletes them), so nothing
    // here needs backups and the table may go with the stack.
    const table = new dynamodb.TableV2(this, "Rooms", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      timeToLiveAttribute: "ttl",
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // ---------- Website: private S3 bucket behind CloudFront ----------
    // The bucket is never public: CloudFront reads it with Origin Access
    // Control, and only over HTTPS.
    const bucket = new s3.Bucket(this, "Site", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
    const distribution = new cloudfront.Distribution(this, "Cdn", {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
      },
      defaultRootObject: "index.html",
      // North America and Europe only: the cheapest price class.
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      comment: `La Grande (${stage})`,
    });
    const siteUrl = `https://${distribution.distributionDomainName}`;

    // ---------- Game server: Rust on Graviton (arm64, ~20% cheaper) ----------
    const server = new lambda.Function(this, "GameServer", {
      runtime: lambda.Runtime.PROVIDED_AL2023,
      architecture: lambda.Architecture.ARM_64,
      handler: "bootstrap",
      // Zipped on Linux by cargo-lambda, so `bootstrap` stays executable.
      code: lambda.Code.fromAsset(path.join(root, "target/lambda/lagrande-lambda/bootstrap.zip")),
      // Memory also buys CPU: 512 MB keeps a move and the bot turns after it
      // well under 100 ms.
      memorySize: 512,
      timeout: Duration.seconds(10),
      logGroup: new logs.LogGroup(this, "GameServerLogs", {
        retention: logs.RetentionDays.TWO_WEEKS,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      environment: {
        TABLE_NAME: table.tableName,
        // Only the game's own pages may connect. Dev also accepts the local
        // Vite server, to test a local client against the AWS backend.
        ALLOWED_ORIGINS: [siteUrl, ...(dev ? ["http://localhost:5173"] : [])].join(","),
        RUST_LOG: "info",
      },
      description: `La Grande game server (${stage})`,
    });
    table.grantReadWriteData(server);

    // ---------- WebSocket API ----------
    const integration = (name: string) => new WebSocketLambdaIntegration(name, server);
    const api = new apigwv2.WebSocketApi(this, "Sockets", {
      apiName: `lagrande-${stage}`,
      connectRouteOptions: { integration: integration("ConnectIntegration") },
      disconnectRouteOptions: { integration: integration("DisconnectIntegration") },
      defaultRouteOptions: { integration: integration("MessageIntegration") },
    });
    const live = new apigwv2.WebSocketStage(this, "Live", {
      webSocketApi: api,
      stageName: "live",
      autoDeploy: true,
      // A ceiling against abuse: far above what friends' games need.
      throttle: { rateLimit: 50, burstLimit: 100 },
    });
    // Replies go back through the API's management endpoint. A separate policy
    // (not the function's default one) avoids a dependency loop: the API
    // needs the function, and this policy needs the API.
    new iam.Policy(this, "ManageConnections", {
      roles: [server.role!],
      statements: [
        new iam.PolicyStatement({
          actions: ["execute-api:ManageConnections"],
          resources: [this.formatArn({ service: "execute-api", resource: api.apiId, resourceName: `${live.stageName}/POST/@connections/*` })],
        }),
      ],
    });

    // ---------- Publish the client, and tell it where the server is ----------
    const dist = path.join(root, "client/dist");
    // Vite's hashed files never change: browsers keep them for a year.
    new s3deploy.BucketDeployment(this, "Assets", {
      destinationBucket: bucket,
      destinationKeyPrefix: "assets/",
      sources: [s3deploy.Source.asset(path.join(dist, "assets"))],
      cacheControl: [s3deploy.CacheControl.fromString("public, max-age=31536000, immutable")],
      prune: false,
    });
    // Everything else (the page, the engine, the model, sounds) is checked
    // again on each visit, so an update shows at once.
    new s3deploy.BucketDeployment(this, "Pages", {
      destinationBucket: bucket,
      sources: [
        s3deploy.Source.asset(dist, { exclude: ["assets", "assets/**"] }),
        s3deploy.Source.jsonData("config.json", { serverUrl: live.url, ...(props.feedbackUrl ? { feedbackUrl: props.feedbackUrl } : {}) }),
      ],
      cacheControl: [s3deploy.CacheControl.fromString("public, max-age=0, must-revalidate")],
      prune: false,
      distribution,
      distributionPaths: ["/*"],
    });

    // ---------- Alarms ----------
    if (props.alertEmail) {
      const topic = new sns.Topic(this, "Alerts", { displayName: `La Grande ${stage} alerts` });
      topic.addSubscription(new subs.EmailSubscription(props.alertEmail));
      const alarm = (id: string, metric: cloudwatch.IMetric, threshold: number, what: string) =>
        new cloudwatch.Alarm(this, id, {
          metric,
          threshold,
          evaluationPeriods: 1,
          comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
          treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
          alarmDescription: what,
        }).addAlarmAction(new actions.SnsAction(topic));
      alarm("ServerErrors", server.metricErrors({ period: Duration.minutes(5) }), 5, "The game server failed 5+ times in 5 minutes");
      alarm("ServerThrottles", server.metricThrottles({ period: Duration.minutes(5) }), 1, "The game server hit its concurrency limit");
    }

    new CfnOutput(this, "SiteUrl", { value: siteUrl, description: "Open the game here" });
    new CfnOutput(this, "ServerUrl", { value: live.url, description: "The WebSocket address (in config.json)" });
    new CfnOutput(this, "TableName", { value: table.tableName });
  }
}
