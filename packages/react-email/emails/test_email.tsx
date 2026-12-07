import { Text } from "@react-email/components"
import { Callout, Detail } from "../ui/Callout"
import { Heading } from "../ui/Heading"
import { Layout } from "../ui/Layout"

type TestEmailProps = {
  project_name: string
  email: string
}

export default function TestEmail({
  project_name = "{{ project_name }}",
  email = "{{ email }}",
}: TestEmailProps) {
  return (
    <Layout
      title="{{ copy.title }}"
      preview="{{ copy.preview }}"
      project_name={project_name}
    >
      <Heading>{"{{ copy.heading }}"}</Heading>
      <Text style={bodyTextStyle}>{"{{ copy.greeting }}"}</Text>
      <Text style={bodyTextStyle}>
        {"{{ copy.body }}"}
      </Text>
      <Callout>
        <Detail label="{{ copy.recipient }}" value={email} />
      </Callout>
      <Text style={supportingTextStyle}>
        {"{{ copy.ignore }}"}
      </Text>
    </Layout>
  )
}

const bodyTextStyle = {
  color: "#334155",
  fontSize: "15px",
  lineHeight: "26px",
  margin: "0 0 18px",
}

const supportingTextStyle = {
  color: "#64748b",
  fontSize: "14px",
  lineHeight: "23px",
  margin: "0 0 16px",
}
