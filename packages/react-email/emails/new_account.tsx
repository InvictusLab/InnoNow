import { Text } from "@react-email/components"
import { LinkButton } from "../ui/Button"
import { Callout, Detail } from "../ui/Callout"
import { Heading } from "../ui/Heading"
import { Layout } from "../ui/Layout"
import { Link } from "../ui/Link"

type NewAccountProps = {
  project_name: string
  username: string
  password: string
  link: string
}

export default function NewAccount({
  project_name = "{{ project_name }}",
  username = "{{ username }}",
  password = "{{ password }}",
  link = "{{ link }}",
}: NewAccountProps) {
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
        <Detail label="{{ copy.username }}" value={username} />
        <Detail label="{{ copy.password }}" value={password} />
      </Callout>
      <Text style={bodyTextStyle}>
        {"{{ copy.dashboard }}"}
      </Text>
      <LinkButton href={link}>{"{{ copy.action }}"}</LinkButton>
      <Text style={supportingTextStyle}>
        {"{{ copy.copy_link }}"}
        <br />
        <Link href={link}>{link}</Link>
      </Text>
      <Text style={supportingTextStyle}>
        {"{{ copy.change }}"}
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
